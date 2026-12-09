import assert from 'node:assert/strict';
import test from 'node:test';
import { cancellationReason, cancellationStock } from '../../src/services/invoiceCancellation.js';
import { authorize } from '../../src/middleware/workspaceRoles.js';

test('invoice cancellation requires a reason and restores paid and free boxes by original batch', () => {
  assert.equal(cancellationReason(' entry error '), 'entry error');
  assert.throws(() => cancellationReason(' '), /reason/);
  const rows = [
    { batchStock: 'batch', medicine: 'med', batchNumber: 'B1', quantityBoxes: 20, bonusBoxes: 2 },
    { batchStock: 'batch', medicine: 'med', batchNumber: 'B1', quantityBoxes: 5, bonusBoxes: 1 }
  ];
  assert.equal(cancellationStock(rows).get('batch').quantity, 28);
  assert.throws(() => cancellationStock([{ ...rows[0], batchStock: undefined }]), /incomplete/);
  assert.throws(() => cancellationStock([rows[0], { ...rows[1], medicine: 'other' }]), /inconsistent/);
});

test('workspace permissions deny staff by default and allow only listed staff roles', () => {
  const status = (middleware, workspaceRole) => {
    const response = { status(code) { this.code = code; return this; }, json() { return this.code; } };
    return middleware({ user: { workspaceRole } }, response, () => 200);
  };
  assert.equal(status(authorize(), 'owner'), 200);
  assert.equal(status(authorize(), 'operator'), 403);
  assert.equal(status(authorize('operator'), 'operator'), 200);
  assert.equal(status(authorize('operator'), 'salesman'), 403);
  assert.equal(status(authorize('salesman'), 'salesman'), 200);
  assert.equal(status(authorize('salesman'), undefined), 403);
});
