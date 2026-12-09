import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { after, test } from 'node:test';
import AuditEvent from '../../src/models/AuditEvent.js';
import BatchStock from '../../src/models/BatchStock.js';
import Customer from '../../src/models/Customer.js';
import LedgerEntry from '../../src/models/LedgerEntry.js';
import SalesBill from '../../src/models/SalesBill.js';
import { cancelInvoice } from '../../src/services/invoiceCancellation.js';
import { connectTestDb, disconnectTestDb } from '../helpers/db.js';

let ready;
try {
  await connectTestDb('pharma_test_cancel');
  ready = /ReplicaSet|Sharded/i.test(mongoose.connection.getClient().topology.description.type);
  after(disconnectTestDb);
} catch (error) {
  if (process.env.TEST_MONGO_URI) throw error;
  console.error('[test] Cancellation integration suite skipped:', error.message);
}

test('invoice cancellation retains invoice, reverses original ledger entry and stock once, and records audit', { skip: !ready }, async () => {
  const actor = new mongoose.Types.ObjectId();
  const medicine = new mongoose.Types.ObjectId();
  const expiryDate = new Date('2099-01-01');
  const customer = await Customer.create({ storeName: 'Shop', phone: '03001234567', address: 'Road', routeArea: 'Area', currentBalance: 80 });
  const batch = await BatchStock.create({ medicine, batchNumber: 'B1', expiryDate, totalBoxesAvailable: 5 });
  const bill = await SalesBill.create({
    invoiceNumber: 'TEST-SALE', customer: customer._id, biller: actor, grossAmount: 100, netAmount: 100, paidAmount: 20, creditAmount: 80,
    items: [{ medicine, batchStock: batch._id, batchNumber: 'B1', expiryDate, quantityBoxes: 10, bonusBoxes: 2, tpPriceBox: 10, mrpPriceBox: 15, lineTotal: 100 }]
  });
  await LedgerEntry.create({ partyType: 'customer', customer: customer._id, transactionType: 'sale', referenceNo: bill.invoiceNumber,
    balanceAfter: 80, debit: 100, credit: 20 });
  await assert.rejects(cancelInvoice(bill._id, ' ', actor), /reason/);
  assert.equal((await BatchStock.findById(batch._id)).totalBoxesAvailable, 5);

  await SalesBill.updateOne({ _id: bill._id }, { $set: { deliveryStatus: 'dispatched' } });
  await assert.rejects(cancelInvoice(bill._id, 'Blocked', actor), error =>
    error.statusCode === 409 && /dispatch/.test(error.message) && /Delivery & Collections/.test(error.nextStep));
  assert.equal((await BatchStock.findById(batch._id)).totalBoxesAvailable, 5);
  assert.equal(await LedgerEntry.countDocuments(), 1);
  await SalesBill.updateOne({ _id: bill._id }, { $set: { deliveryStatus: 'pending' } });

  const cancelled = await cancelInvoice(bill._id, 'Invoice entry error', actor);
  assert.ok(cancelled.cancelledAt);
  assert.equal((await BatchStock.findById(batch._id)).totalBoxesAvailable, 17);
  assert.equal((await Customer.findById(customer._id)).currentBalance, 0);
  const reversal = await LedgerEntry.findOne({ referenceNo: 'VOID-TEST-SALE' });
  assert.equal(reversal.debit, 20);
  assert.equal(reversal.credit, 100);
  const audit = await AuditEvent.findOne({ entityId: bill.id });
  assert.equal(audit.before.creditAmount, 80);
  assert.equal(audit.after.creditAmount, 0);
  await assert.rejects(cancelInvoice(bill._id, 'Try again', actor), /already cancelled/);
  assert.equal(await SalesBill.countDocuments(), 1);
  assert.equal(await LedgerEntry.countDocuments(), 2);
});
