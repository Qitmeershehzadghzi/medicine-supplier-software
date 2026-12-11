import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import AuditEvent from '../../src/models/AuditEvent.js';
import BatchStock from '../../src/models/BatchStock.js';
import Company from '../../src/models/Company.js';
import Customer from '../../src/models/Customer.js';
import LedgerEntry from '../../src/models/LedgerEntry.js';
import Medicine from '../../src/models/Medicine.js';
import SalesBill from '../../src/models/SalesBill.js';
import { request } from '../helpers/api.js';
import { connectTestDb, disconnectTestDb, daysFromNow } from '../helpers/db.js';

let ready;
try {
  await connectTestDb('pharma_test_revision');
  ready = true;
  after(disconnectTestDb);
} catch (error) {
  if (process.env.TEST_MONGO_URI) throw error;
  console.error('[test] Invoice revision integration skipped:', error.message);
}

async function fixture(suffix, paymentMode) {
  Object.assign(process.env, {
    OWNER_EMAIL: 'revision@example.test', OWNER_USERNAME: 'owner',
    OWNER_PASSWORD: 'Invoice Revision Test Account', JWT_SECRET: 'revision-jwt-integration-test-secret'
  });
  const login = await request('POST', '/api/auth/login', {
    body: { username: process.env.OWNER_USERNAME, password: process.env.OWNER_PASSWORD }
  });
  assert.equal(login.status, 200, JSON.stringify(login.body));
  const api = (method, path, body) => request(method, '/api/' + path, { token: login.body.data.token, body });
  const company = await Company.create({ name: 'Supplier ' + suffix, code: 'SUP-' + suffix });
  const store = await Customer.create({ storeName: 'Shop ' + suffix, phone: '03001234567', address: 'Road', routeArea: 'Area' });
  const medicine = async brandName => Medicine.create({
    brandName, genericFormula: 'Ingredient', strength: '500 mg', company: company.id, packaging: { boxesPerCarton: 10 },
    pricing: { costPerBox: 3, tpPerBox: 10, mrpPerBox: 25 }
  });
  const first = await medicine('Original ' + suffix);
  const second = await medicine('Added ' + suffix);
  const batch = (med, batchNumber, available, days) => BatchStock.create({
    medicine: med.id, batchNumber, expiryDate: daysFromNow(days), costPriceBox: 3,
    tpPriceBox: 10, mrpPriceBox: 25, totalBoxesAvailable: available
  });
  const original = await batch(first, 'ORIGINAL', 10, 10);
  const early = await batch(second, 'EARLY', 1, 15);
  const later = await batch(second, 'LATER', 9, 20);
  const created = await api('POST', 'sales', {
    customerId: store.id, paymentMode, items: [{ medicineId: first.id, boxes: 3, bonusBoxes: 1 }]
  });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const invoice = created.body.data;
  return { api, invoice, store, second, original, early, later };
}

const stock = async batch => (await BatchStock.findById(batch.id)).totalBoxesAvailable;
const correction = invoice => ({
  revision: 0, reason: 'Correct wholesale rate and replace free boxes with a discount', notes: '',
  items: [{ lineId: invoice.items[0]._id, boxes: 3, bonusBoxes: 0, tpPriceBox: 20, discountPercent: 10 }]
});

test('invoice edit is atomic, preserves the receipt number and supports cancellation of the corrected bill', { skip: !ready }, async () => {
  const { api, invoice, store, second, original, early, later } = await fixture('CREDIT', 'credit');
  const path = 'sales/' + invoice._id;
  const payload = correction(invoice);
  const addition = { medicineId: second.id, boxes: 2, bonusBoxes: 1, tpPriceBox: 5, discountPercent: 0 };
  const rejected = await api('PATCH', path, { ...payload, items: [...payload.items, { ...addition, boxes: 100 }] });
  assert.equal(rejected.status, 400);
  assert.deepEqual(await Promise.all([original, early, later].map(stock)), [6, 1, 9]);
  assert.equal((await Customer.findById(store.id)).currentBalance, 30);
  const attempts = await Promise.all([
    api('PATCH', path, { ...payload, items: [...payload.items, addition] }),
    api('PATCH', path, { ...payload, items: [...payload.items, addition] })
  ]);
  assert.deepEqual(attempts.map(attempt => attempt.status).sort(), [200, 409]);
  const edited = attempts.find(attempt => attempt.status === 200);
  assert.equal(edited.status, 200, JSON.stringify(edited.body));
  assert.equal(edited.body.data.invoiceNumber, invoice.invoiceNumber);
  assert.equal(edited.body.data.invoiceDate, invoice.invoiceDate);
  assert.equal(edited.body.data.netAmount, 64);
  assert.equal(edited.body.data.creditAmount, 64);
  assert.equal(edited.body.data.totalProfit, 46);
  assert.equal(edited.body.data.revision, 1);
  assert.deepEqual(edited.body.data.items.map(row => [row.batchNumber, row.quantityBoxes, row.bonusBoxes]),
    [['ORIGINAL', 3, 0], ['EARLY', 1, 0], ['LATER', 1, 1]]);
  assert.deepEqual(await Promise.all([original, early, later].map(stock)), [7, 0, 7]);
  assert.equal((await Customer.findById(store.id)).currentBalance, 64);
  assert.equal((await LedgerEntry.findOne({ transactionType: 'invoice_revision', referenceNo: invoice.invoiceNumber })).debit, 34);
  const event = await AuditEvent.findOne({ action: 'edited', entityId: invoice._id });
  assert.equal(event.before.netAmount, 30);
  assert.equal(event.after.netAmount, 64);
  assert.equal((await api('PATCH', path, payload)).status, 409);

  const register = await api('GET', 'sales?view=register&page=1&search=Added%20CREDIT');
  assert.deepEqual(register.body.data.map(row => row.invoiceNumber), [invoice.invoiceNumber]);
  assert.equal('items' in register.body.data[0], false);
  assert.equal(register.body.hasMore, false);
  const medicines = await api('GET', 'medicines');
  assert.deepEqual(medicines.body.data.map(row => [row.brandName, row.totalStockBoxes, row.activeBatchesCount]),
    [['Added CREDIT', 7, 1], ['Original CREDIT', 7, 1]]);
  const summary = await api('GET', 'reports/dashboard-summary');
  assert.equal(summary.body.data.totalInventoryBoxes, 14);
  assert.equal(summary.body.data.totalReceivables, 64);
  const cancelled = await api('POST', path + '/cancel', { reason: 'Reverse corrected invoice' });
  assert.equal(cancelled.status, 200, JSON.stringify(cancelled.body));
  assert.deepEqual(await Promise.all([original, early, later].map(stock)), [10, 1, 9]);
  assert.equal((await Customer.findById(store.id)).currentBalance, 0);
});

test('cash edits require confirmed movement and dispatched or collected invoices cannot be changed', { skip: !ready }, async () => {
  const { api, invoice, store, original } = await fixture('CASH', 'cash');
  const path = 'sales/' + invoice._id;
  const payload = correction(invoice);
  assert.equal((await api('PATCH', path, payload)).status, 409);
  assert.equal(await stock(original), 6);
  const revised = await api('PATCH', path, { ...payload, cashChange: 24 });
  assert.equal(revised.status, 200, JSON.stringify(revised.body));
  assert.equal(revised.body.data.paidAmount, 54);
  assert.equal((await Customer.findById(store.id)).currentBalance, 0);
  const refund = await api('PATCH', path, {
    ...payload, revision: 1, cashChange: -6, items: [{ ...payload.items[0], tpPriceBox: 20, discountPercent: 20 }]
  });
  assert.equal(refund.status, 200, JSON.stringify(refund.body));
  const month = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit' }).format(new Date());
  const report = await api('GET', 'reports/monthly-activity?month=' + month);
  assert.deepEqual(report.body.data.totals, { moneyIn: 54, moneyOut: 6, net: 48 });
  await SalesBill.updateOne({ _id: invoice._id }, { $set: { deliveryStatus: 'dispatched' } });
  assert.match((await api('PATCH', path, { ...payload, revision: 2 })).body.message, /dispatch/);

  const credit = await fixture('COLLECTED', 'credit');
  const receipt = await credit.api('POST', 'ledgers/customer-payment', { customerId: credit.store.id, amount: 5 });
  assert.equal(receipt.status, 201, JSON.stringify(receipt.body));
  const blocked = await credit.api('PATCH', 'sales/' + credit.invoice._id, correction(credit.invoice));
  assert.equal(blocked.status, 409);
  assert.match(blocked.body.message, /later collections/);
});
