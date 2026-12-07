import { it } from 'node:test';
import assert from 'node:assert/strict';
import { financialSummary } from '../../src/utils/financialSummary.js';

it('includes returns, inventory losses and expenses in operating profit', () => {
  const result = financialSummary(
    [{ netAmount: 1000, totalProfit: 300 }],
    [{ returnType: 'sales_return', totalAmount: 100, profitImpact: -30 }, { returnType: 'purchase_return', totalAmount: 200, profitImpact: 10 }],
    [{ amount: 50 }], [{ lossAmount: 20 }]
  );
  assert.equal(result.netSales, 900);
  assert.equal(result.returnProfitImpact, -20);
  assert.equal(result.operatingProfit, 210);
});
it('shows losses when customer credits and expenses exceed gross profit', () => {
  assert.equal(financialSummary([{ netAmount: 100, totalProfit: 20 }], [{ returnType: 'sales_return', totalAmount: 100, profitImpact: -100 }], [{ amount: 30 }], []).operatingProfit, -110);
});
it('handles an empty reporting period', () => {
  assert.equal(financialSummary([], [], [], []).operatingProfit, 0);
});
