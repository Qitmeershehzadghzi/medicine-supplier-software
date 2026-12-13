import { test } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { simulate } from '../../src/utils/simulateFullMonth.js';

const id = () => new mongoose.Types.ObjectId();
function fixture() {
  const companies = Array.from({ length: 8 }, (_, i) => ({ _id: id(), name: 'Supplier ' + i }));
  const stores = Array.from({ length: 10 }, (_, i) => ({
    _id: id(),
    storeName: 'Store ' + i,
    address: 'Karachi',
    routeArea: 'Central',
  }));
  const medicines = Array.from({ length: 24 }, (_, i) => ({
    _id: id(),
    brandName: 'Demo ' + i,
    company: companies[i % 8]._id,
    pricing: {
      costPerBox: 185 + i * 24,
      tpPerBox: 240 + i * 28,
      mrpPerBox: 310 + i * 29,
      defaultTradeDiscount: 5,
    },
    packaging: { boxesPerCarton: 10 + (i % 4) },
  }));
  return { actor: id(), companies, stores, medicines };
}

test('month closing stays independent of December collections and replenishment', () => {
  const input = fixture();
  const {
    data,
    reports: [nov, dec],
  } = simulate(input);
  assert.equal(nov.invoices, 270);
  assert.equal(dec.invoices, 72);
  assert.equal(nov.purchaseBills, 32);
  assert.equal(dec.purchaseBills, 16);
  assert.ok(nov.netSales >= 6000000 && nov.netSales <= 8000000 && nov.operatingProfit > 0);
  assert.equal(nov.receivables, dec.openingReceivables);
  assert.equal(nov.payables, dec.openingPayables);
  assert.equal(nov.inventoryValue, dec.openingInventory);
  assert.equal(nov.closingBoxes, dec.openingBoxes);
  assert.equal(data.DeliverySheet.filter((s) => s.status === 'active').length, 1);
  assert.equal(data.DeliverySheet.at(-1).date.toISOString(), '2026-12-12T10:00:00.000Z');
  assert.equal(data.ReturnClaim.filter((r) => r.returnType === 'sales_return').length, 4);
  assert.equal(data.ReturnClaim.filter((r) => r.returnType === 'purchase_return').length, 2);
  assert.equal(data.StockAdjustment.length, 2);
  assert.equal(new Set(data.SalesBill.map((b) => b.paymentMode)).size, 4);
  assert.equal(
    new Set(data.LedgerEntry.filter((e) => e.transactionType === 'payment_in').map((e) => e.paymentMethod))
      .size,
    4,
  );
  assert.deepEqual(simulate(input).reports, [nov, dec]);
});

test('replay issues from earliest valid batch, including free boxes, damage and restocking', () => {
  const { data } = simulate(fixture());
  const batches = data.BatchStock.map((b) => ({ ...b, left: b.totalBoxesInward }));
  const events = [...data.SalesBill, ...data.ReturnClaim, ...data.StockAdjustment].sort(
    (a, b) => a.createdAt - b.createdAt,
  );
  for (const e of events) {
    if (e.lossAmount != null) {
      batches.find((b) => b._id.equals(e.batchStock)).left -= e.boxes;
      continue;
    }
    for (const line of e.items) {
      const lot = batches.find((b) => b.batchNumber === line.batchNumber);
      if (e.returnType) {
        lot.left += (e.returnType === 'sales_return' ? 1 : -1) * line.quantityBoxes;
        continue;
      }
      const first = batches
        .filter(
          (b) =>
            b.medicine.equals(line.medicine) &&
            b.left > 0 &&
            !b.isDamaged &&
            b.createdAt <= e.invoiceDate &&
            b.expiryDate > e.invoiceDate,
        )
        .sort((a, b) => a.expiryDate - b.expiryDate)[0];
      assert.equal(first.batchNumber, line.batchNumber);
      assert.equal(line.unitCostBox, lot.costPriceBox);
      lot.left -= line.quantityBoxes + line.bonusBoxes;
      assert.ok(lot.left >= 0);
    }
  }
  for (const lot of batches) assert.equal(lot.left, lot.totalBoxesAvailable);
});

test('unprofitable master pricing stops simulation', () => {
  const input = fixture();
  for (const m of input.medicines) m.pricing.costPerBox = m.pricing.tpPerBox * 2;
  assert.throws(() => simulate(input), /November profit/);
});
