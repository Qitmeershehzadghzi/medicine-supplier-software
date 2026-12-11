import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import Company from '../../src/models/Company.js';
import Customer from '../../src/models/Customer.js';
import Expense from '../../src/models/Expense.js';
import LedgerEntry from '../../src/models/LedgerEntry.js';
import AuditEvent from '../../src/models/AuditEvent.js';
import BatchStock from '../../src/models/BatchStock.js';
import Medicine from '../../src/models/Medicine.js';
import User from '../../src/models/User.js';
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
  const billingStore = await api('GET', 'customers/' + store.id + '?view=billing');
  assert.equal(billingStore.body.data.currentBalance, first.body.data.netAmount);
  assert.equal('pendingBills' in billingStore.body.data, false);
  const dispatch = await api('GET', 'sales?view=dispatch');
  assert.deepEqual(dispatch.body.data.map(row => row.invoiceNumber), [first.body.data.invoiceNumber]);
  assert.equal(dispatch.body.data[0].customer.routeArea, 'Central');
  assert.equal('items' in dispatch.body.data[0], false);
  assert.deepEqual((await api('GET', `medicines/${medicine}/stock`)).body.data.stock, { received: 100, onHand: 50, sellable: 50 });
  const expires = await api('GET', 'inventory/expiry-alerts');
  assert.equal(expires.body.data.near30Days.find(batch => batch.batchNumber === 'EARLY').totalBoxesAvailable, 50);

  assert.equal((await receipt('LATER', daysFromNow(60).toISOString(), 10, 0)).status, 201);
  const second = await sell(50, 2);
  assert.equal(second.status, 201, JSON.stringify(second.body));
  assert.deepEqual(second.body.data.items.map(item => [item.batchNumber, item.quantityBoxes, item.bonusBoxes]),
    [['EARLY', 50, 0], ['LATER', 0, 2]]);
  assert.deepEqual((await api('GET', `medicines/${medicine}/stock`)).body.data.stock, { received: 110, onHand: 8, sellable: 8 });
  const reorder = await api('GET', 'inventory/reorder-alerts');
  assert.equal(reorder.status, 200);
  assert.equal(reorder.body.data.find(row => row.medicine._id === medicine)?.currentStockBoxes, 8);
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

test('company stock includes zero-stock medicines and restocks an existing medicine with optional price updates', { skip: !ready }, async () => {
  const api = await ownerApi();
  const company = await Company.create({ name: 'Restock Pharma', code: 'RESTOCK' });
  const other = await Company.create({ name: 'Other Supplier', code: 'OTHER-STOCK' });
  const store = await Customer.create({ storeName: 'Restock Medical', phone: '03001111111', address: 'Road', routeArea: 'Central' });
  const values = { brandName: 'Restock Medicine', genericFormula: 'Test Ingredient', strength: '500 mg',
    packaging: { boxesPerCarton: 10 }, pricing: { costPerBox: 100, tpPerBox: 150, mrpPerBox: 175 } };
  const result = await api('POST', 'medicines', { ...values, company: company.id });
  assert.equal(result.status, 201);
  const medicine = result.body.data._id;
  const otherMedicine = (await api('POST', 'medicines', { ...values, company: other.id })).body.data._id;
  async function stock() {
    const response = await api('GET', 'inventory/summary');
    assert.equal(response.status, 200, JSON.stringify(response.body));
    return response.body.data.find(row => row._id === medicine);
  }

  const purchase = (batchNumber, expiryDate, boxes, updates = {}) => ({
    companyId: company.id, items: [{ medicineId: medicine, batchNumber, expiryDate,
      packagingBought: { boxes }, costPriceBox: 100, ...updates }]
  });
  assert.equal((await stock()).sellable, 0);
  assert.equal((await stock()).company._id, company.id);
  const firstExpiry = daysFromNow(20).toISOString();
  const secondExpiry = daysFromNow(40).toISOString();
  assert.equal((await api('POST', 'purchases', purchase('SOLD', firstExpiry, 12))).status, 201);
  const sale = await api('POST', 'sales', { customerId: store.id, items: [{ medicineId: medicine, boxes: 12 }] });
  assert.equal(sale.status, 201);
  assert.equal((await stock()).onHand, 0);

  const restock = await api('POST', 'purchases', purchase('RESTOCKED', secondExpiry, 20, {
    costPriceBox: 110, tpPriceBox: 160, mrpPriceBox: 190, updateCatalogPrices: true
  }));
  assert.equal(restock.status, 201, JSON.stringify(restock.body));
  const row = await stock();
  assert.equal(row.onHand, 20);
  assert.equal(row.sellable, 20);
  assert.equal(row.pricing.costPerBox, 110);
  assert.equal(row.pricing.tpPerBox, 160);
  assert.equal(row.pricing.mrpPerBox, 190);
  assert.equal(await Medicine.countDocuments({ company: company.id }), 1);
  const audited = await AuditEvent.findOne({ entity: 'medicine', entityId: medicine, action: 'rates changed' });
  assert.equal(audited.before.pricing.tpPerBox, 150);
  assert.equal(audited.after.pricing.tpPerBox, 160);
  assert.equal((await api('GET', 'sales/' + sale.body.data._id)).body.data.items[0].tpPriceBox, 150);

  const mismatch = await api('POST', 'purchases', purchase('RESTOCKED', daysFromNow(41).toISOString(), 5, {
    tpPriceBox: 999, updateCatalogPrices: true
  }));
  assert.equal(mismatch.status, 400);
  assert.equal((await stock()).onHand, 20);
  assert.equal((await stock()).pricing.tpPerBox, 160);

  const more = await api('POST', 'purchases', purchase('restocked', secondExpiry, 5, { costPriceBox: 115 }));
  assert.equal(more.status, 201);
  const restockedBatches = await BatchStock.find({ medicine, batchNumber: 'RESTOCKED' });
  assert.equal(restockedBatches.length, 1);
  assert.equal(restockedBatches[0].totalBoxesAvailable, 25);
  assert.equal((await stock()).pricing.costPerBox, 110);

  await BatchStock.create([
    { medicine, batchNumber: 'EXPIRED', expiryDate: new Date('2000-01-01'), totalBoxesAvailable: 3 },
    { medicine, batchNumber: 'HELD', expiryDate: secondExpiry, totalBoxesAvailable: 4, isDamaged: true }
  ]);
  const overview = (await api('GET', 'inventory/summary')).body.data;
  const held = overview.find(item => item._id === medicine);
  assert.deepEqual([held.onHand, held.sellable], [32, 25]);
  const empty = overview.find(item => item._id === otherMedicine);
  assert.deepEqual([empty.company._id, empty.sellable], [other.id, 0]);

  const operator = await User.create({
    name: 'Restock Operator', username: 'restock-operator', email: 'restock-operator@example.test',
    password: 'Restock Operator Password', workspaceRole: 'operator'
  });
  const login = await request('POST', '/api/auth/login', { body: { username: operator.username, password: 'Restock Operator Password' } });
  assert.equal(login.status, 200);
  const forbidden = await request('POST', '/api/purchases', {
    token: login.body.data.token,
    body: purchase('RESTOCKED', secondExpiry, 1, { tpPriceBox: 750, updateCatalogPrices: true })
  });
  assert.equal(forbidden.status, 403);
  assert.deepEqual([(await stock()).sellable, (await stock()).pricing.tpPerBox], [25, 160]);
});
