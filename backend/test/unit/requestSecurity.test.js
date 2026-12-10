import assert from 'node:assert/strict';
import test from 'node:test';
import { limitRequests, requestSecurity, restrictOrigins, validateRequestKeys } from '../../src/middleware/requestSecurity.js';
import { errorHandler } from '../../src/middleware/errorMiddleware.js';

function invoke(middleware, request = {}) {
  const headers = {};
  const response = {
    statusCode: 200,
    set(name, value) { if (typeof name === 'object') Object.assign(headers, name); else headers[name] = value; },
    status(value) { this.statusCode = value; return this; },
    json(value) { this.body = value; }
  };
  const req = { query: {}, get: () => undefined, ...request };
  let continued = false;
  middleware(req, response, () => { continued = true; });
  return { req, headers, response, continued };
}

test('API security headers include a unique request identifier and a restrictive CSP', () => {
  const first = invoke(requestSecurity(true));
  assert.equal(first.continued, true);
  assert.equal(first.headers['X-Request-Id'], first.req.id);
  assert.notEqual(first.req.id, invoke(requestSecurity(true)).req.id);
  assert.match(first.headers['Content-Security-Policy'], /default-src 'none'/);
  assert.ok(first.headers['Strict-Transport-Security']);
});

test('production CORS gate accepts only listed browser origins', () => {
  const gate = restrictOrigins('https://office.example, https://billing.example', true);
  assert.equal(invoke(gate, { get: () => 'https://office.example' }).continued, true);
  assert.equal(invoke(gate).continued, true);
  assert.equal(invoke(gate, { get: () => 'https://office.example.evil.example' }).response.statusCode, 403);
  assert.equal(invoke(gate, { get: () => 'http://localhost:5174' }).response.statusCode, 403);
});

test('rejects nested MongoDB operators, path keys and duplicate query parameters', () => {
  assert.equal(invoke(validateRequestKeys, { body: { items: [{ medicineId: { $ne: '' } }] } }).response.statusCode, 400);
  assert.equal(invoke(validateRequestKeys, { body: { 'pricing.amount': 12 } }).response.statusCode, 400);
  assert.equal(invoke(validateRequestKeys, { query: { 'search[$ne]': '' } }).response.statusCode, 400);
  assert.equal(invoke(validateRequestKeys, { query: { search: ['one', 'two'] } }).response.statusCode, 400);
  assert.equal(invoke(validateRequestKeys, { body: { items: [{ discountPercent: 5 }] } }).continued, true);
});

test('blocks bursts per client and allows that client to retry after the window', () => {
  let clock = 0;
  const limiter = limitRequests({ max: 2, windowMs: 60000, now: () => clock });
  const client = { ip: '192.0.2.1' };
  assert.equal(invoke(limiter, client).continued, true);
  assert.equal(invoke(limiter, client).continued, true);
  const blocked = invoke(limiter, client);
  assert.equal(blocked.response.statusCode, 429);
  assert.equal(blocked.headers['Retry-After'], '60');
  assert.equal(invoke(limiter, { ip: '192.0.2.2' }).continued, true);
  clock = 60000;
  assert.equal(invoke(limiter, client).continued, true);
});

test('production 500 does not disclose the internal message or stack', () => {
  const previous = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  try {
    const { response } = invoke((req, res, next) => errorHandler(new Error('private connection details'), req, res, next), {
      id: 'trace-id', method: 'GET'
    });
    assert.equal(response.statusCode, 500);
    assert.deepEqual(response.body, {
      success: false, error: 'The server could not complete this request.',
      message: 'The server could not complete this request.', requestId: 'trace-id'
    });
  } finally {
    if (previous === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previous;
  }
});
