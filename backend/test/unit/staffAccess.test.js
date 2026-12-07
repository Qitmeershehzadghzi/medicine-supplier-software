import assert from 'node:assert/strict';
import test from 'node:test';
import jwt from 'jsonwebtoken';
import User from '../../src/models/User.js';
import { protect } from '../../src/middleware/authMiddleware.js';
import salesRoutes from '../../src/routes/salesRoutes.js';
import reportRoutes from '../../src/routes/reportRoutes.js';
import userRoutes from '../../src/routes/userRoutes.js';

test('a disabled account or superseded staff token cannot reach the workspace', async t => {
  process.env.OWNER_EMAIL = 'owner@example.test';
  process.env.OWNER_USERNAME = 'owner';
  process.env.JWT_SECRET = 'unit-test-only-signing-secret-for-staff-sessions';
  const staff = {
    _id: '507f1f77bcf86cd799439012', name: 'Operator', workspaceRole: 'operator',
    isActive: true, sessionVersion: 2
  };
  t.mock.method(User, 'findOne', query => ({
    select: async () => Object.entries(query).every(([key, value]) =>
      value && typeof value === 'object' ? value.$in.includes(staff[key]) : staff[key] === value
    ) ? staff : null
  }));

  async function check(version) {
    const token = jwt.sign({ id: staff._id, version }, process.env.JWT_SECRET);
    const req = { headers: { authorization: 'Bearer ' + token } };
    const res = { status(code) { this.code = code; return this; }, json() {} };
    let nextCalled = false;
    await protect(req, res, () => { nextCalled = true; });
    return nextCalled ? req.user.workspaceRole : res.code;
  }

  assert.equal(await check(2), 'operator');
  assert.equal(await check(1), 401);
  assert.equal(await check(undefined), 401);
  staff.isActive = false;
  assert.equal(await check(2), 401);
});

test('invoice cancellation, profit reports and user management are owner-only', () => {
  const cancelGuard = salesRoutes.stack.find(layer => layer.route?.path === '/:id/cancel').route.stack[0].handle;
  const reportsGuard = reportRoutes.stack.find(layer => layer.route?.path === '/daily-sales').route.stack[1].handle;
  const staffGuard = userRoutes.stack[1].handle;

  for (const guard of [cancelGuard, reportsGuard, staffGuard]) {
    const res = { status(code) { this.code = code; return this; }, json() { return this.code; } };
    const allow = role => guard({ user: { workspaceRole: role } }, res, () => 200);
    assert.equal(allow('owner'), 200);
    assert.equal(allow('operator'), 403);
    assert.equal(allow('salesman'), 403);
  }
});
