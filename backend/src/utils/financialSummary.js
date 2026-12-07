const sum = (rows, field) => rows.reduce((n, row) => n + Number(row[field] || 0), 0);
const round = value => Math.round(value * 100) / 100;
export const financialSummary = (bills, returns, expenses, adjustments) => {
  const salesReturns = returns.filter(r => r.returnType === 'sales_return');
  const returnCredits = sum(salesReturns, 'totalAmount');
  const invoiceProfit = sum(bills, 'totalProfit');
  const returnProfitImpact = sum(returns, 'profitImpact');
  const stockLoss = sum(adjustments, 'lossAmount');
  const operatingExpenses = sum(expenses, 'amount');
  return {
    invoicedSales: round(sum(bills, 'netAmount')),
    returnCredits: round(returnCredits),
    netSales: round(sum(bills, 'netAmount') - returnCredits),
    invoiceProfit: round(invoiceProfit),
    returnProfitImpact: round(returnProfitImpact),
    stockLoss: round(stockLoss),
    operatingExpenses: round(operatingExpenses),
    operatingProfit: round(invoiceProfit + returnProfitImpact - stockLoss - operatingExpenses)
  };
};
