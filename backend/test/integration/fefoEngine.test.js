import mongoose from 'mongoose';
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import BatchStock from '../../src/models/BatchStock.js';
import { allocateBatchesFEFO, getActiveBatchesWithExpiryInfo } from '../../src/services/fefoEngine.js';
import { connectTestDb, disconnectTestDb, daysAgo, daysFromNow } from '../helpers/db.js';

let dbReady = false;
try {
  await connectTestDb('pharma_test_fefo');
  dbReady = true;
} catch (err) {
  if (process.env.TEST_MONGO_URI) throw err;
  console.error(`[test] MongoDB not reachable - FEFO integration suite SKIPPED (${err.message})`);
}

// File-level teardown: runs once after every suite in this file finishes
if (dbReady) {
  after(async () => {
    await disconnectTestDb();
  });
}

describe('FEFO engine (integration)', { skip: !dbReady }, () => {
  const medicineId = new mongoose.Types.ObjectId();
  const price = { costPriceBox: 100, tpPriceBox: 150, mrpPriceBox: 220 };
  let batches;

  before(async () => {
    batches = await BatchStock.create([
      // [0] expired - must never be sold
      { medicine: medicineId, batchNumber: 'EXP-001', expiryDate: daysAgo(5), totalBoxesAvailable: 100, totalBoxesInward: 100, ...price },
      // [1] damaged/quarantined - must never be sold
      { medicine: medicineId, batchNumber: 'DMG-001', expiryDate: daysFromNow(200), totalBoxesAvailable: 200, totalBoxesInward: 200, isDamaged: true, ...price },
      // [2] expires soonest among sellable
      { medicine: medicineId, batchNumber: 'NEAR-30', expiryDate: daysFromNow(10), totalBoxesAvailable: 300, totalBoxesInward: 300, ...price },
      // [3] expires second
      { medicine: medicineId, batchNumber: 'NEAR-90', expiryDate: daysFromNow(50), totalBoxesAvailable: 400, totalBoxesInward: 400, ...price },
      // [4] expires last
      { medicine: medicineId, batchNumber: 'FAR-200', expiryDate: daysFromNow(200), totalBoxesAvailable: 500, totalBoxesInward: 500, ...price }
    ]);
  });

  it('auto-allocates whole boxes from nearest-expiry batches only (excludes expired & damaged)', async () => {
    const allocations = await allocateBatchesFEFO(medicineId, 500);
    assert.equal(allocations.length, 2);
    assert.equal(allocations[0].batchNumber, 'NEAR-30');
    assert.equal(allocations[0].allocatedBoxes, 300);
    assert.equal(allocations[1].batchNumber, 'NEAR-90');
    assert.equal(allocations[1].allocatedBoxes, 200);
    const total = allocations.reduce((s, a) => s + a.allocatedBoxes, 0);
    assert.equal(total, 500);
  });

  it('splits a request across as many batches as needed, always earliest expiry first', async () => {
    const allocations = await allocateBatchesFEFO(medicineId, 350);
    assert.equal(allocations.length, 2);
    assert.equal(allocations[0].batchNumber, 'NEAR-30');
    assert.equal(allocations[1].batchNumber, 'NEAR-90');
  });

  it('takes from a single batch when it has enough stock', async () => {
    const allocations = await allocateBatchesFEFO(medicineId, 250);
    assert.equal(allocations.length, 1);
    assert.equal(allocations[0].batchNumber, 'NEAR-30');
    assert.equal(allocations[0].allocatedBoxes, 250);
  });

  it('rejects when total sellable stock is insufficient', async () => {
    await assert.rejects(
      () => allocateBatchesFEFO(medicineId, 5000),
      /Insufficient total stock/
    );
  });

  it('allows a manual batch override when stock is available', async () => {
    const farBatch = batches[4];
    const allocations = await allocateBatchesFEFO(medicineId, 120, farBatch._id);
    assert.equal(allocations.length, 1);
    assert.equal(allocations[0].batchStockId.toString(), farBatch._id.toString());
    assert.equal(allocations[0].allocatedBoxes, 120);
  });

  it('rejects a manual override on an expired batch', async () => {
    await assert.rejects(
      () => allocateBatchesFEFO(medicineId, 10, batches[0]._id),
      /expired/
    );
  });

  it('rejects a manual override on a damaged/quarantined batch', async () => {
    await assert.rejects(
      () => allocateBatchesFEFO(medicineId, 10, batches[1]._id),
      /damaged/
    );
  });

  it('rejects a manual override with insufficient stock in that batch', async () => {
    await assert.rejects(
      () => allocateBatchesFEFO(medicineId, 9999, batches[3]._id),
      /Insufficient stock/
    );
  });

  it('rejects an unknown manual batch id', async () => {
    await assert.rejects(
      () => allocateBatchesFEFO(medicineId, 10, new mongoose.Types.ObjectId()),
      /not found/
    );
  });

  it('lists only sellable batches with correct expiry status tags', async () => {
    const active = await getActiveBatchesWithExpiryInfo(medicineId);
    assert.equal(active.length, 3);
    // sorted by expiry ascending
    assert.deepEqual(active.map(b => b.batchNumber), ['NEAR-30', 'NEAR-90', 'FAR-200']);
    const statusByBatch = Object.fromEntries(active.map(b => [b.batchNumber, b.expiryStatus]));
    assert.equal(statusByBatch['NEAR-30'], 'near_30_days');
    assert.equal(statusByBatch['NEAR-90'], 'near_90_days');
    assert.equal(statusByBatch['FAR-200'], 'valid');
    // none of the listed batches are damaged or expired
    for (const b of active) {
      assert.equal(b.isDamaged, false);
      assert.ok(new Date(b.expiryDate) > new Date());
    }
  });
});
