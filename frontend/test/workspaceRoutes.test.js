import assert from 'node:assert/strict';
import test from 'node:test';
import { nextWorkspacePath, screenForPath, workspacePaths } from '../src/workspaceRoutes.js';

test('workspace paths are deep-linkable and unique', () => {
  assert.equal(new Set(Object.values(workspacePaths)).size, Object.keys(workspacePaths).length);
  assert.equal(screenForPath('/home', 'owner'), 'overview');
  assert.equal(screenForPath('/stock/receive/', 'operator'), 'purchases');
  assert.equal(screenForPath('/invoices', 'salesman'), 'sales');
  assert.equal(screenForPath('/billing', 'salesman'), null);
  assert.equal(screenForPath('/settings/business', 'operator'), null);
  assert.equal(screenForPath('/reports/sales', 'owner'), 'sales_report');
  assert.equal(screenForPath('/reports/purchases', 'owner'), 'purchase_report');
  assert.equal(screenForPath('/reports/purchases', 'operator'), null);
  assert.equal(screenForPath('/reports/customers', 'owner'), 'customer_report');
  assert.equal(screenForPath('/reports/customers', 'operator'), null);
  assert.equal(nextWorkspacePath('/reports/customers?store=abc', 'owner'), '/reports/customers?store=abc');
});

test('login restores allowed internal paths and denies external or role-restricted paths', () => {
  assert.equal(nextWorkspacePath('/billing?store=abc', 'operator'), '/billing?store=abc');
  for (const path of ['/billing', '//external.invalid/billing', 'https://external.invalid', '/settings/staff', '/does-not-exist']) {
    assert.equal(nextWorkspacePath(path, 'salesman'), '/home');
  }
});
