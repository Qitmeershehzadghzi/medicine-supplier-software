// Only additive, non-unique indexes. Never syncIndexes() against a live installation.
export const indexes = [
  ['SalesBill',{'items.medicine':1,invoiceDate:1},'perf_medicine_period'],
  ['Expense',{date:-1,_id:-1},'perf_expense_page'],
  ['SalesBill',{invoiceDate:1,netAmount:1,totalProfit:1},'perf_active_sales',{cancelledAt:null}],
  ['PurchaseBill',{billDate:1,netAmount:1},'perf_purchase_value'],
  ['ReturnClaim',{claimDate:-1,_id:-1},'perf_claim_page'],
  ['BatchStock',{medicine:1,expiryDate:1},'perf_fefo',{isDamaged:false,totalBoxesAvailable:{$gt:0}}],
  ['BatchStock',{expiryDate:1,_id:1},'perf_batch_page'],
  ['LedgerEntry',{date:-1,_id:-1},'perf_cash_page'],
  ['LedgerEntry',{date:1,transactionType:1,credit:1,debit:1,invoicePaidChange:1},'perf_cash_flow']
];
export function performanceIndexes(schema,model) {
  for (const [name,key,index,partialFilterExpression] of indexes) {
    if(name===model) schema.index(key,{name:index,...(partialFilterExpression?{partialFilterExpression}:{})});
  }
}
