import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { after, test } from 'node:test';
import Company from '../../src/models/Company.js';
import Customer from '../../src/models/Customer.js';
import Medicine from '../../src/models/Medicine.js';
import BatchStock from '../../src/models/BatchStock.js';
import LedgerEntry from '../../src/models/LedgerEntry.js';
import { confirmImport, previewImport } from '../../src/services/importService.js';
import { connectTestDb, disconnectTestDb } from '../helpers/db.js';

let ready;
try {
  await connectTestDb('pharma_test_import');
  ready = /ReplicaSet|Sharded/i.test(mongoose.connection.getClient().topology.description.type);
  after(disconnectTestDb);
} catch (error) {
  if (process.env.TEST_MONGO_URI) throw error;
  console.error('[test] Import integration suite skipped:', error.message);
}

test('opening imports preview without writes and confirm atomically with ledger and stock records', { skip: !ready }, async () => {
  process.env.JWT_SECRET = 'integration-test-workspace-only-signing-secret';
  const actor = new mongoose.Types.ObjectId();

  async function importRows(kind, source, countDocuments) {
    const proof = await previewImport(kind, source, actor);
    assert.ok(proof.token);
    const independentPreview = await previewImport(kind, source, actor);
    assert.ok(independentPreview.token);
    assert.equal(await countDocuments(), 0);
    await assert.rejects(confirmImport(kind, source + ' ', proof.token, actor), /differs from the preview/);
    assert.equal(await countDocuments(), 0);
    const first = () => confirmImport(kind, source, proof.token, actor);
    const second = () => confirmImport(kind, source, independentPreview.token, actor);
    const results = kind === 'stock' ? await Promise.all([first(), second()]) : [await first(), await second()];
    assert.deepEqual(results.map(result => result.count), [1, 1]);
    assert.equal((await first()).count, 1);
    assert.equal((await previewImport(kind, source, actor)).token, null);
    assert.equal(await countDocuments(), 1);
  }

  await importRows('companies', 'name,code,phone,address,openingPayable\nNorth,N,0123,Road,40', () => Company.countDocuments());
  await importRows('stores', 'storeName,phone,address,routeArea,openingBalance\nGreen,03001234567,Road,Route,60', () => Customer.countDocuments());
  assert.equal((await Company.findOne()).currentBalance, 40);
  assert.equal((await Customer.findOne()).currentBalance, 60);
  assert.equal(await LedgerEntry.countDocuments({ transactionType: 'adjustment' }), 2);
  await importRows('medicines', 'brandName,genericFormula,company,boxesPerCarton,costPerBox,tradePrice,mrp\nBrand,Formula,North,20,10,12,13', () => Medicine.countDocuments());
  await importRows('stock', 'company,medicine,batchNumber,expiryDate,quantity,purchaseRate,mrp\nNorth,Brand,B1,2099-01-01,25,9,13', () => BatchStock.countDocuments());
  const reformatted = '\uFEFFcompany,medicine,batchNumber,expiryDate,quantity,purchaseRate,mrp\r\n"North","Brand","b1","01-01-2099","25","9.00","13"\r\n';
  const conflict = await previewImport('stock', reformatted, actor);
  assert.equal(conflict.rows[0].conflict.canAdd, true);
  await assert.rejects(confirmImport('stock', reformatted, conflict.token, actor), /Add to existing/);
  assert.equal((await BatchStock.findOne()).totalBoxesAvailable, 25);
  await confirmImport('stock', reformatted, conflict.token, actor, [conflict.rows[0].row]);
  assert.equal(await BatchStock.countDocuments(), 1);
  assert.equal((await BatchStock.findOne()).totalBoxesAvailable, 50);
});
