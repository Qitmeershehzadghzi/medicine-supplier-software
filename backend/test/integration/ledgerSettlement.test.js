import mongoose from 'mongoose';
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import Customer from '../../src/models/Customer.js';
import SalesBill from '../../src/models/SalesBill.js';
import LedgerEntry from '../../src/models/LedgerEntry.js';
import {
  postCustomerTransaction,
  settleCustomerCreditBills,
  calculateCustomerAging
} from '../../src/services/ledgerService.js';
import { connectTestDb, disconnectTestDb, daysAgo } from '../helpers/db.js';

let dbReady = false;
try {
  await connectTestDb('pharma_test_ledger');
  dbReady = true;
} catch (err) {
  if (process.env.TEST_MONGO_URI) throw err;
  console.error(`[test] MongoDB not reachable - ledger settlement suite SKIPPED (${err.message})`);
}

// File-level teardown: runs once after every suite in this file finishes
if (dbReady) {
  after(async () => {
    await disconnectTestDb();
  });
}

const makeCreditBill = async (customer, { amount, invoiceDate, invoiceNumber }) => {
  const netAmount = amount;
  return SalesBill.create({
    invoiceNumber,
    customer: customer._id,
    biller: new mongoose.Types.ObjectId(),
    invoiceDate,
    items: [],
    grossAmount: netAmount,
    totalDiscountAmount: 0,
    netAmount,
    paymentMode: 'credit',
    paidAmount: 0,
    creditAmount: netAmount,
    deliveryStatus: 'delivered',
    totalProfit: 0
  });
};

describe('Customer credit-bill settlement (integration)', { skip: !dbReady }, () => {
  let customer;

  before(async () => {
    customer = await Customer.create({
      storeName: 'Settlement Test Pharmacy',
      ownerName: 'Test Owner',
      phone: '0300-0000000',
      address: 'Test Address',
      routeArea: 'Test Route',
      drugLicenseNo: 'DL-TEST-01',
      creditLimit: 100000,
      creditDays: 15,
      currentBalance: 100000
    });
  });

  it('posts a customer transaction and updates the running balance', async () => {
    const { entry, customer: updated } = await postCustomerTransaction({
      customerId: customer._id,
      transactionType: 'sale',
      referenceNo: 'INV-TEST-1',
      debit: 10000,
      credit: 0,
      paymentMethod: 'credit',
      description: 'Test credit sale'
    });

    assert.equal(updated.currentBalance, 110000);
    assert.equal(entry.balanceAfter, 110000);
    assert.equal(entry.paymentMethod, 'credit'); // enum now allows it
    assert.equal(entry.debit, 10000);
    assert.equal(entry.credit, 0);
  });

  it('stores a custom transaction date when provided', async () => {
    const { entry } = await postCustomerTransaction({
      customerId: customer._id,
      transactionType: 'payment_in',
      referenceNo: 'REC-TEST-1',
      debit: 0,
      credit: 1000,
      paymentMethod: 'cash',
      date: daysAgo(10),
      description: 'Back-dated test receipt'
    });
    assert.ok(entry.date < new Date(Date.now() - 9 * 24 * 60 * 60 * 1000), 'entry.date should be ~10 days old');
  });

  it('settles payments against the OLDEST open credit bills first', async () => {
    // Re-seed a clean pair of open bills on the same customer
    const billOld = await makeCreditBill(customer, {
      amount: 30000,
      invoiceDate: daysAgo(40),
      invoiceNumber: 'CR-OLD-01'
    });
    const billNew = await makeCreditBill(customer, {
      amount: 20000,
      invoiceDate: daysAgo(5),
      invoiceNumber: 'CR-NEW-01'
    });

    const settled = await settleCustomerCreditBills(customer._id, 25000);

    assert.equal(settled, 25000);
    const refreshedOld = await SalesBill.findById(billOld._id);
    const refreshedNew = await SalesBill.findById(billNew._id);
    assert.equal(refreshedOld.creditAmount, 5000, 'oldest bill reduced first');
    assert.equal(refreshedNew.creditAmount, 20000, 'newer bill untouched yet');
  });

  it('continues onto the next bill once the oldest is fully settled', async () => {
    const settled = await settleCustomerCreditBills(customer._id, 6000);
    assert.equal(settled, 6000);

    const billOld = await SalesBill.findOne({ invoiceNumber: 'CR-OLD-01' });
    const billNew = await SalesBill.findOne({ invoiceNumber: 'CR-NEW-01' });
    assert.equal(billOld.creditAmount, 0);
    assert.equal(billNew.creditAmount, 19000, 'remaining payment flows into the next-oldest bill');
  });

  it('settles nothing for a zero amount and does not touch bills', async () => {
    const before = await SalesBill.findOne({ invoiceNumber: 'CR-NEW-01' });
    const settled = await settleCustomerCreditBills(customer._id, 0);
    const after = await SalesBill.findOne({ invoiceNumber: 'CR-NEW-01' });
    assert.equal(settled, 0);
    assert.equal(after.creditAmount, before.creditAmount);
  });

  it('clears all open bills when the payment exceeds the outstanding total', async () => {
    const settled = await settleCustomerCreditBills(customer._id, 999999);
    const billNew = await SalesBill.findOne({ invoiceNumber: 'CR-NEW-01' });
    assert.equal(settled, 19000);
    assert.equal(billNew.creditAmount, 0);
  });
});

describe('Aging report buckets (integration)', { skip: !dbReady }, () => {
  let customer2;

  before(async () => {
    customer2 = await Customer.create({
      storeName: 'Aging Test Pharmacy',
      ownerName: 'Owner Two',
      phone: '0300-0000001',
      address: 'Aging Address',
      routeArea: 'Saddar',
      drugLicenseNo: 'DL-TEST-02',
      creditLimit: 10000,
      creditDays: 15,
      currentBalance: 8000
    });
    await makeCreditBill(customer2, {
      amount: 8000,
      invoiceDate: daysAgo(45),
      invoiceNumber: 'AG-OLD-01'
    });
  });

  it('places a 45-day-old unpaid bill in the 30+ days bucket with HIGH risk', async () => {
    const report = await calculateCustomerAging();
    const row = report.find(r => r.customerId.toString() === customer2._id.toString());
    assert.ok(row, 'customer with balance should appear in aging report');
    assert.equal(row.totalBalance, 8000);
    assert.equal(row.days0to15, 0);
    assert.equal(row.days16to30, 0);
    assert.equal(row.days30Plus, 8000);
    assert.equal(row.riskLevel, 'HIGH');
    assert.equal(row.isOverLimit, false);
  });
});

describe('Ledger entries are physically written', { skip: !dbReady }, () => {
  it('created entries for earlier tests exist and carry expected fields', async () => {
    const entries = await LedgerEntry.find({ customer: { $exists: true } }).sort({ date: 1, createdAt: 1 });
    assert.ok(entries.length >= 2, `expected at least 2 ledger entries, got ${entries.length}`);
    const backdated = entries.find(e => e.referenceNo === 'REC-TEST-1');
    assert.ok(backdated, 'back-dated receipt entry should exist');
    assert.equal(backdated.paymentMethod, 'cash');
  });
});
