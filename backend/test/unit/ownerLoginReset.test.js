import assert from 'node:assert/strict';
import test from 'node:test';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User from '../../src/models/User.js';
import { resetOwner } from '../../src/services/resetOwnerService.js';
import { request } from '../helpers/api.js';

const id = '507f1f77bcf86cd799439019';
const env = { OWNER_EMAIL: ' Owner@Example.Test ', OWNER_USERNAME: ' CounterOwner ',
  OWNER_PASSWORD: 'New owner password 123', JWT_SECRET: 'unit-key-for-testing-owner-session-signatures' };
const account = { _id: id, name: 'Owner', email: 'owner@example.test', username: 'counterowner' };

test('owner can sign in with either trimmed email or username and receives precise login errors', async t => {
  Object.assign(process.env, env);
  const owner = { ...account, isActive: true, sessionVersion: 0,
    matchPassword: async value => value === env.OWNER_PASSWORD };
  t.mock.method(User, 'exists', async () => ({ _id: id }));
  t.mock.method(User, 'findOne', query => {
    assert.equal(query.email, account.email);
    assert.equal(query.username, account.username);
    return { select: async () => owner };
  });
  for (const body of [{ email: ' OWNER@Example.Test ' }, { username: ' CounterOwner ' }]) {
    const result = await request('POST', '/api/auth/login', { body: { ...body, password: env.OWNER_PASSWORD } });
    assert.equal(result.status, 200);
    assert.equal(jwt.verify(result.body.data.token, env.JWT_SECRET).version, 0);
  }
  const wrong = await request('POST', '/api/auth/login', { body: { email: account.email, password: 'incorrect' } });
  assert.equal(wrong.status, 401);
  assert.match(wrong.body.message, /credentials/);
  owner.isActive = false;
  const disabled = await request('POST', '/api/auth/login', { body: { username: account.username, password: env.OWNER_PASSWORD } });
  assert.equal(disabled.status, 403);
  assert.match(disabled.body.message, /disabled/);
});

test('reset targets only the owner, stores a bcrypt hash, re-enables login and revokes old sessions', async t => {
  Object.assign(process.env, env);
  const owner = { ...account, isActive: false, sessionVersion: 0 };
  t.mock.method(User, 'find', () => ({ limit: async () => [owner] }));
  t.mock.method(User, 'updateOne', async (query, update) => {
    assert.equal(query._id, id);
    assert.equal(query.workspaceRole, null);
    assert.equal(query.email, account.email);
    assert.equal(query.username, account.username);
    assert.notEqual(update.$set.password, env.OWNER_PASSWORD);
    assert.equal(await bcrypt.compare(env.OWNER_PASSWORD, update.$set.password), true);
    Object.assign(owner, update.$set);
    owner.sessionVersion += update.$inc.sessionVersion;
    return { matchedCount: 1 };
  });
  assert.equal(await resetOwner(env), 'reset');
  assert.equal(owner.isActive, true);
  t.mock.method(User, 'findOne', () => ({ select: async () => owner }));
  for (const tokenData of [{ id }, { id, version: 0 }]) {
    const token = jwt.sign(tokenData, env.JWT_SECRET);
    assert.equal((await request('GET', '/api/auth/me', { token })).status, 401);
  }
  const token = jwt.sign({ id, version: 1 }, env.JWT_SECRET);
  assert.equal((await request('GET', '/api/auth/me', { token })).status, 200);
});

test('reset creates a missing owner and refuses to update a staff identity', async t => {
  let candidates = [];
  t.mock.method(User, 'find', () => ({ limit: async () => candidates }));
  const create = t.mock.method(User, 'create', async data => {
    assert.equal(data.email, account.email);
    assert.equal(data.username, account.username);
    assert.equal(data.password, env.OWNER_PASSWORD);
  });
  const update = t.mock.method(User, 'updateOne', async () => { throw new Error('Unexpected update'); });
  assert.equal(await resetOwner(env), 'created');
  candidates = [{ ...account, workspaceRole: 'operator' }];
  await assert.rejects(resetOwner(env), /conflicts/);
  assert.equal(create.mock.callCount(), 1);
  assert.equal(update.mock.callCount(), 0);
});
