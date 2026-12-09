import { resetOwner } from '../../src/services/resetOwnerService.js';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import User from '../../src/models/User.js';
import SalesBill from '../../src/models/SalesBill.js';
import Customer from '../../src/models/Customer.js';
import LedgerEntry from '../../src/models/LedgerEntry.js';
import { connectTestDb, disconnectTestDb } from '../helpers/db.js';
import { request, staffRestricted } from '../helpers/api.js';

let ready;
try {
  await connectTestDb('pharma_test_roles');
  ready = true;
  after(disconnectTestDb);
} catch (error) {
  if (process.env.TEST_MONGO_URI) throw error;
  console.error('[test] Staff API integration skipped:', error.message);
}

test('database-authenticated Operator and Salesman receive 403 and Salesman data stays scoped', { skip: !ready }, async () => {
  process.env.OWNER_EMAIL = 'owner@example.test';
  process.env.OWNER_USERNAME = 'owner';
  process.env.JWT_SECRET = 'phase1-staff-api-integration-test-secret';
  const password = 'Role Integration Password';
  const credentials = { password };
  const [operator, salesman] = await User.create([
    { ...credentials, email: 'operator@example.test', name: 'Operator', username: 'operator', workspaceRole: 'operator' },
    { ...credentials, email: 'salesman@example.test', name: 'Salesman', username: 'salesman', workspaceRole: 'salesman' }
  ]);
  const customer = await Customer.create({ storeName: 'Store', phone: '03001234567', address: 'Street', routeArea: 'Area' });
  const common = { customer: customer._id, items: [], grossAmount: 10, netAmount: 10, totalProfit: 3 };
  const [own, other] = await SalesBill.create([
    { ...common, invoiceNumber: 'ROLE-OWN', biller: salesman._id },
    { ...common, invoiceNumber: 'ROLE-OTHER', biller: operator._id }
  ]);
  for (const user of [operator, salesman]) {
    await LedgerEntry.create({ partyType: 'customer', customer: customer._id, recordedBy: user._id,
      transactionType: 'payment_in', referenceNo: user.username, debit: 0, credit: 10, balanceAfter: 0 });
  }

  for (const user of [operator, salesman]) {
    const authenticated = await request('POST', '/api/auth/login', { body: { username: user.username, password } });
    assert.equal(authenticated.status, 200);
    const { token } = authenticated.body.data;
    for (const [method, path] of staffRestricted) {
      assert.equal((await request(method, path, { token })).status, 403, user.workspaceRole + ' ' + path);
    }
    if (user.workspaceRole === 'operator') {
      assert.equal((await request('GET', '/api/sales', { token })).body.data.length, 2);
    } else {
      assert.equal((await request('GET', '/api/sales/' + other.id, { token })).status, 404);
      const list = await request('GET', '/api/sales?billerId=' + operator.id, { token });
      assert.deepEqual(list.body.data.map(invoice => invoice._id), [own.id]);
      assert.equal('totalProfit' in list.body.data[0], false);
      const receipts = await request('GET', '/api/sales/my-collections', { token });
      assert.deepEqual(receipts.body.data.map(receipt => receipt.referenceNo), ['salesman']);
    }
  }
});

test('owner reset persists the bcrypt password, leaves staff alone and revokes MongoDB-backed owner sessions', { skip: !ready }, async () => {
  const env = { OWNER_EMAIL: 'reset@example.test', OWNER_USERNAME: 'reset-owner', OWNER_PASSWORD: 'Initial Owner Password' };
  Object.assign(process.env, env, { JWT_SECRET: 'phase1-owner-reset-integration-test-secret' });
  assert.equal(await resetOwner(env), 'created');
  const existing = await User.findOne({ email: env.OWNER_EMAIL });
  const beforeStaff = await User.find({ workspaceRole: { $exists: true } }).select('+password').lean();
  const oldLogin = await request('POST', '/api/auth/login', { body: { email: env.OWNER_EMAIL, password: env.OWNER_PASSWORD } });
  assert.equal(oldLogin.status, 200);
  await User.updateOne({ _id: existing._id }, { $set: { isActive: false } });
  const updated = { ...env, OWNER_PASSWORD: 'Replacement Owner Password' };
  assert.equal(await resetOwner(updated), 'reset');
  assert.deepEqual(await User.find({ workspaceRole: { $exists: true } }).select('+password').lean(), beforeStaff);
  assert.equal((await request('GET', '/api/auth/me', { token: oldLogin.body.data.token })).status, 401);
  assert.equal((await request('POST', '/api/auth/login', { body: { username: env.OWNER_USERNAME, password: env.OWNER_PASSWORD } })).status, 401);
  assert.equal((await request('POST', '/api/auth/login', { body: { username: env.OWNER_USERNAME, password: updated.OWNER_PASSWORD } })).status, 200);
});
