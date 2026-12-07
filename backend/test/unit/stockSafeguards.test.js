import { describe, it, mock, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import BatchStock from '../../src/models/BatchStock.js';
import { allocateBatchesFEFO } from '../../src/services/fefoEngine.js';
import { addInwardStock, deductSalesStock } from '../../src/services/stockService.js';
import { withTransaction } from '../../src/utils/withTransaction.js';

afterEach(() => mock.restoreAll());
describe('Stock integrity', () => {
  it('rejects a manual batch belonging to another medicine', async () => {
    mock.method(BatchStock, 'findById', () => Promise.resolve({ medicine: 'other' }));
    await assert.rejects(allocateBatchesFEFO('requested', 1, 'batch'), /different medicine/);
  });
  it('requires positive whole-box FEFO requests', async () => {
    for (const boxes of [0, -1, 0.5, Infinity]) await assert.rejects(allocateBatchesFEFO('medicine', boxes), /positive whole/);
  });
  it('deducts only from sufficient, undamaged, unexpired stock in one database operation', async () => {
    let captured;
    mock.method(BatchStock, 'findOneAndUpdate', (query, update) => {
      captured = { query, update };
      return Promise.resolve({ medicine: 'medicine', totalBoxesAvailable: 2 });
    });
    await deductSalesStock('batch', 3);
    assert.equal(captured.query.isDamaged, false);
    assert.deepEqual(captured.query.totalBoxesAvailable, { $gte: 3 });
    assert.ok(captured.query.expiryDate.$gt instanceof Date);
    assert.deepEqual(captured.update, { $inc: { totalBoxesAvailable: -3 } });
  });
  it('rejects a failed stock reservation instead of saving a negative balance', async () => {
    mock.method(BatchStock, 'findOneAndUpdate', () => Promise.resolve(null));
    await assert.rejects(deductSalesStock('batch', 3), { statusCode: 400 });
  });
  it('does not revive quarantined inventory on a new inward receipt', async () => {
    const expiryDate = new Date('2030-01-01');
    let saved = false;
    mock.method(BatchStock, 'findOne', () => Promise.resolve({ expiryDate, isDamaged: true, totalBoxesAvailable: 10, totalBoxesInward: 10, costPriceBox: 100, save: async () => { saved = true; } }));
    await assert.rejects(addInwardStock({ medicineId: 'medicine', batchNumber: 'B1', expiryDate, totalBoxes: 1, costPriceBox: 100 }), /Quarantined/);
    assert.equal(saved, false);
  });
  it('rejects changing an existing batch expiry date', async () => {
    mock.method(BatchStock, 'findOne', () => Promise.resolve({ expiryDate: new Date('2030-01-01'), totalBoxesAvailable: 10, totalBoxesInward: 10, costPriceBox: 100 }));
    await assert.rejects(addInwardStock({ medicineId: 'medicine', batchNumber: 'B1', expiryDate: new Date('2031-01-01'), totalBoxes: 1, costPriceBox: 100 }), /different expiry/);
  });
  it('refuses to execute partial financial writes without transaction support', async () => {
    let called = false;
    await assert.rejects(withTransaction(async () => { called = true; }), { statusCode: 503 });
    assert.equal(called, false);
  });
});
