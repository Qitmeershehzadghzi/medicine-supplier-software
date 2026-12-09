import assert from 'node:assert/strict';
import test from 'node:test';
import { loginConfigMessage } from '../../src/config/loginConfig.js';

test('login configuration flags a template MongoDB URI and an undersized signing secret', () => {
  const env = { OWNER_EMAIL: 'owner@example.test', OWNER_USERNAME: 'owner', JWT_SECRET: 'x'.repeat(32) };
  assert.match(loginConfigMessage({ ...env, MONGO_URI: 'mongodb+srv://user:password@cluster.xxxxx.mongodb.net/pharmadistro' }), /example cluster/);
  assert.match(loginConfigMessage({ ...env, JWT_SECRET: 'too-short' }), /32 characters/);
  assert.equal(loginConfigMessage({ ...env, MONGO_URI: 'mongodb://127.0.0.1/pharmadistro' }), null);
});
