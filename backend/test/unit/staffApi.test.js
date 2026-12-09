import mongoose from 'mongoose';
import SalesBill from '../../src/models/SalesBill.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import jwt from 'jsonwebtoken';
import User from '../../src/models/User.js';
import { request, staffRestricted } from '../helpers/api.js';

test('Express API returns 403 for Operator and Salesman on restricted routes', async t => {
  process.env.OWNER_EMAIL = 'owner@example.test';
  process.env.OWNER_USERNAME = 'owner';
  process.env.JWT_SECRET = 'phase1-restricted-api-unit-test-secret';
  const staff = [
    { _id: '507f1f77bcf86cd799439012', workspaceRole: 'operator' },
    { _id: '507f1f77bcf86cd799439013', workspaceRole: 'salesman' }
  ];
  t.mock.method(User, 'findOne', query => ({
    select: async () => query.workspaceRole ? staff.find(account => account._id === query._id) : null
  }));
  for (const account of staff) {
    const token = jwt.sign({ id: account._id, version: 0 }, process.env.JWT_SECRET);
    for (const [method, path] of staffRestricted) {
      const result = await request(method, path, { token });
      assert.equal(result.status, 403, account.workspaceRole + ' ' + path);
    }
  }
  const token = jwt.sign({ id: staff[1]._id, version: 0 }, process.env.JWT_SECRET);
  assert.equal((await request('POST', '/api/ledgers/customer-payment', { token })).status, 403);
  assert.equal((await request('GET', '/api/reports/daily-sales')).status, 401);
});

test('blocked invoice cancellation returns the exact reason and a next step through the API', async t => {
  process.env.OWNER_EMAIL = 'owner@example.test';
  process.env.OWNER_USERNAME = 'owner';
  process.env.JWT_SECRET = 'phase1-cancellation-api-unit-test-secret';
  const ownerId = '507f1f77bcf86cd799439019';
  const token = jwt.sign({ id: ownerId }, process.env.JWT_SECRET);
  t.mock.method(User, 'findOne', () => ({ select: async () => ({ _id: ownerId }) }));
  t.mock.method(mongoose.connection, 'getClient', () => ({ topology: { description: { type: 'ReplicaSetWithPrimary' } } }));
  t.mock.method(mongoose, 'startSession', async () => ({ withTransaction: fn => fn(), endSession: async () => {} }));
  t.mock.method(SalesBill, 'findById', () => ({ session: async () => ({ deliveryStatus: 'dispatched' }) }));

  const result = await request('POST', '/api/sales/507f1f77bcf86cd799439011/cancel',
    { token, body: { reason: 'Test' } });
  assert.equal(result.status, 409);
  assert.match(result.body.message, /already left the warehouse/);
  assert.match(result.body.nextStep, /Delivery & Collections/);
});
