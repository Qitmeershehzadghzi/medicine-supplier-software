import assert from 'node:assert/strict';
import test from 'node:test';
import jwt from 'jsonwebtoken';
import User from '../../src/models/User.js';
import { protect } from '../../src/middleware/authMiddleware.js';

test('workspace authentication accepts only the configured account, including legacy tokens', async (t) => {
  process.env.OWNER_EMAIL = 'workspace@example.test';
  process.env.OWNER_USERNAME = 'workspace';
  process.env.JWT_SECRET = 'unit-test-secret-only-for-workspace-authentication';

  const workspaceId = '507f1f77bcf86cd799439011';
  const legacyId = '507f1f77bcf86cd799439012';
  const account = { _id: workspaceId, email: 'workspace@example.test', username: 'workspace', isActive: true };
  t.mock.method(User, 'findOne', query => ({
    select: async () => Object.keys(query).every(key => account[key] === query[key]) ? account : null
  }));

  async function check(payload) {
    const token = payload && jwt.sign(payload, process.env.JWT_SECRET);
    const req = { headers: token ? { authorization: `Bearer ${token}` } : {} };
    const res = {
      status(code) { this.statusCode = code; return this; },
      json(body) { return body; }
    };
    let accepted = false;
    await protect(req, res, error => {
      if (error) throw error;
      accepted = true;
    });
    return { accepted, status: res.statusCode };
  }

  assert.deepEqual(await check({ id: workspaceId }), { accepted: true, status: undefined });
  assert.deepEqual(await check({ id: workspaceId, role: 'admin' }), { accepted: true, status: undefined });
  assert.deepEqual(await check({ id: legacyId, role: 'admin' }), { accepted: false, status: 401 });
  assert.deepEqual(await check({ id: 'invalid' }), { accepted: false, status: 401 });
  assert.deepEqual(await check(null), { accepted: false, status: 401 });
});
