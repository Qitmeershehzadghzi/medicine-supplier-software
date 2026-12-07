import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { nonNegative, wholeQuantity, percentage, validatePayment, validateItems, purchaseLineAmounts } from '../../src/utils/billingValidation.js';

describe('Wholesale billing safeguards', () => {
  it('rejects negative, infinite and invalid financial inputs', () => {
    for (const value of [-1, Infinity, NaN, 'abc']) assert.throws(() => nonNegative(value, 'Amount'), { statusCode: 400 });
    assert.equal(nonNegative('0', 'Amount'), 0);
  });
  it('rejects fractional, negative and unsafe free stock quantities', () => {
    for (const value of [0.5, -2, Infinity, Number.MAX_SAFE_INTEGER + 1]) assert.throws(() => wholeQuantity(value, 'Bonus'));
    assert.equal(wholeQuantity(undefined, 'Bonus'), 0);
  });
  it('allows full discounts but rejects discounts exceeding the price', () => {
    assert.equal(percentage(100), 100);
    assert.throws(() => percentage(101));
  });
  it('rejects overpayments and unsupported payment modes', () => {
    assert.throws(() => validatePayment('credit', 101, 100));
    assert.throws(() => validatePayment('other', 0, 100));
    assert.equal(validatePayment('cash', 100, 100), 100);
  });
  it('rejects malformed or empty bill item collections', () => {
    for (const items of [null, {}, [], [null], [1]]) assert.throws(() => validateItems(items));
    assert.doesNotThrow(() => validateItems([{ medicineId: 'medicine' }]));
  });
  it('applies sequential discounts and spreads cost over bonus boxes', () => {
    const amounts = purchaseLineAmounts(100, 10, 100, 10, 5);
    assert.equal(amounts.gross, 10000);
    assert.equal(amounts.discount, 1450);
    assert.equal(amounts.net, 8550);
    assert.equal(amounts.effectiveCost * 110, 8550);
  });
  it('supports a zero-cost scheme without substituting the default price', () => {
    assert.equal(purchaseLineAmounts(0, 10, 0).effectiveCost, 0);
  });
});
