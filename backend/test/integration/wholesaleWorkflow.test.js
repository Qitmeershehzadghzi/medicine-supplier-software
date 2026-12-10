import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import Company from '../../src/models/Company.js';
import Customer from '../../src/models/Customer.js';
import Expense from '../../src/models/Expense.js';
import LedgerEntry from '../../src/models/LedgerEntry.js';
import { request } from '../helpers/api.js';
import { connectTestDb, daysFromNow, disconnectTestDb } from '../helpers/db.js';

let ready;
try {
  await connectTestDb('pharma_test_wholesale');
  ready = true;
  after(disconnectTestDb);
} catch (error) {
  if (process.env.TEST_MONGO_URI) throw error;
  console.error('[test] Wholesale workflow integration skipped:', error.message);
}

async function ownerApi() {
  Object.assign(process.env, {
    OWNER_EMAIL: 'wholesale@example.test', OWNER_USERNAME: 'owner',
    OWNER_PASSWORD: 'Wholesale Owner Password', JWT_SECRET: 'wholesale-workflow-integration-test-key'
  });
  const login = await request('POST', '/api/auth/login', { body: {
    username: process.env.OWNER_USERNAME, password: process.env.OWNER_PASSWORD
  } });
  assert.equal(login.status, 200, JSON.stringify(login.body));
  return (method, path, body) => request(method, '/api/' + path, { token: login.body.data.token, body });
}

test('discounted inward stock and store invoice persist 100 → 50 boxes, including bonus-only allocations', { skip: !ready }, async () => {
  const api = await ownerApi();
  const company = await Company.create({ name: 'Supplier Ltd', code: 'SUP' });
  const store = await Customer.create({ storeName: 'Medical Shop', phone: '03001234567', address: 'Road', routeArea: 'Central' });
  const medicineResponse = await api('POST', 'medicines', {
    brandName: 'Test Medicine', genericFormula: 'Test Ingredient', strength: '500 mg',
    company: company.id, packaging: { boxesPerCarton: 20 }, pricing: { costPerBox: 100, tpPerBox: 150, mrpPerBox: 175 }
  });
  assert.equal(medicineResponse.status, 201, JSON.stringify(medicineResponse.body));
  const medicine = medicineResponse.body.data._id;
  const receipt = (batchNumber, expiryDate, boxes, bonusBoxes, extra = {}) => api('POST', 'purchases', {
    companyId: company.id, items: [{
      medicineId: medicine, batchNumber, expiryDate, packagingBought: { boxes },
      bonusBoxes, costPriceBox: 100, ...extra
    }]
  });
  const before = await receipt('EARLY', daysFromNow(15).toISOString(), 90, 10, { tradeDiscountPercent: 10, cashDiscountPercent: 5 });
  assert.equal(before.status, 201, JSON.stringify(before.body));
  assert.equal(before.body.data.netAmount, 7695);
  assert.deepEqual((await api('GET', `medicines/${medicine}/stock`)).body.data.stock, { received: 100, onHand: 100, sellable: 100 });

  const sell = (boxes, bonusBoxes = 0) => api('POST', 'sales', {
    customerId: store.id, items: [{ medicineId: medicine, boxes, bonusBoxes }]
  });
  const first = await sell(50);
  assert.equal(first.status, 201, JSON.stringify(first.body));
  assert.equal(first.body.data.items[0].medicineStrength, '500 mg');
  assert.deepEqual((await api('GET', `medicines/${medicine}/stock`)).body.data.stock, { received: 100, onHand: 50, sellable: 50 });
  const expires = await api('GET', 'inventory/expiry-alerts');
  assert.equal(expires.body.data.near30Days.find(batch => batch.batchNumber === 'EARLY').totalBoxesAvailable, 50);

  assert.equal((await receipt('LATER', daysFromNow(60).toISOString(), 10, 0)).status, 201);
  const second = await sell(50, 2);
  assert.equal(second.status, 201, JSON.stringify(second.body));
  assert.deepEqual(second.body.data.items.map(item => [item.batchNumber, item.quantityBoxes, item.bonusBoxes]),
    [['EARLY', 50, 0], ['LATER', 0, 2]]);
  assert.deepEqual((await api('GET', `medicines/${medicine}/stock`)).body.data.stock, { received: 110, onHand: 8, sellable: 8 });
  assert.equal((await sell(9)).status, 400);
  assert.equal((await api('GET', `medicines/${medicine}/stock`)).body.data.stock.onHand, 8);

  const edited = await api('PUT', 'medicines/' + medicine, { strength: '250 mg', isActive: false });
  assert.equal(edited.status, 200, JSON.stringify(edited.body));
  assert.equal((await api('GET', 'medicines?view=active')).body.data.length, 0);
  assert.equal((await api('GET', 'medicines?view=archived')).body.data[0].strength, '250 mg');
  assert.equal((await sell(1)).status, 400);
  const oldInvoice = await api('GET', 'sales/' + first.body.data._id);
  assert.equal(oldInvoice.body.data.items[0].medicineStrength, '500 mg');

  const supplierPayment = await api('POST', 'ledgers/company-payment', { companyId: company.id, amount: 100, paymentMethod: 'cash' });
  assert.equal(supplierPayment.status, 201, JSON.stringify(supplierPayment.body));
  assert.equal(supplierPayment.body.data.company.currentBalance, 8595);
  const receiptPayment = await api('POST', 'ledgers/customer-payment', { customerId: store.id, amount: 50, paymentMethod: 'cash' });
  assert.equal(receiptPayment.status, 201, JSON.stringify(receiptPayment.body));
  assert.equal(receiptPayment.body.data.customer.currentBalance, 14950);
  const month = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit' }).format(new Date());
  const monthReport = await api('GET', 'reports/monthly-activity?month=' + month);
  assert.deepEqual(monthReport.body.data.totals, { moneyIn: 50, moneyOut: 100, net: -50 });
});

test('monthly money report uses the Pakistan month boundary and distinguishes money from credit postings', { skip: !ready }, async () => {
  const api = await ownerApi();
  const date = new Date('2041-01-31T19:00:00Z');
  const credit = { date, partyType: 'customer', transactionType: 'sale', referenceNo: 'CREDIT', balanceAfter: 900, debit: 900, credit: 0 };
  await LedgerEntry.create([
    { ...credit, referenceNo: 'PRIOR', credit: 999, date: new Date(date.getTime() - 1) },
    credit,
    { ...credit, referenceNo: 'CASH', credit: 120 },
    { ...credit, referenceNo: 'RECEIPT', transactionType: 'payment_in', debit: 0, credit: 10.31 },
    { ...credit, referenceNo: 'COMPANY', partyType: 'company', transactionType: 'payment_out', debit: 20.24, credit: 0 },
    { ...credit, referenceNo: 'RETURN', transactionType: 'sales_return', debit: 0, credit: 50 },
    { ...credit, referenceNo: 'NEXT', credit: 999, date: new Date('2041-02-28T19:00:00Z') }
  ]);
  await Expense.create({ date, title: 'Fuel', amount: 12 });
  const report = await api('GET', 'reports/monthly-activity?month=2041-02');
  assert.equal(report.status, 200, JSON.stringify(report.body));
  assert.deepEqual(report.body.data.totals, { moneyIn: 130.31, moneyOut: 32.24, net: 98.07 });
  assert.equal(report.body.data.entries.length, 6);
  assert.equal((await api('GET', 'reports/monthly-activity?month=2041-13')).status, 400);
});
