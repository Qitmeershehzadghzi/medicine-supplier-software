import SalesBill from '../models/SalesBill.js';
import PurchaseBill from '../models/PurchaseBill.js';
import ReturnClaim from '../models/ReturnClaim.js';
import Expense from '../models/Expense.js';
import StockAdjustment from '../models/StockAdjustment.js';
import { financialSummary } from './financialSummary.js';

const round = n => Math.round(n * 100) / 100;
async function total(model, match, group) {
  const [row] = await model.aggregate([{ $match: match }, { $group: { _id: null, ...group } }]);
  return row || {};
}
const sum = field => ({ $sum: '$' + field });
const approved = { $nin: ['draft','rejected'] };

export async function profitTotals(range) {
  const by = field => range ? { [field]: range } : {};
  const [sales, credits, expenses, losses] = await Promise.all([
    total(SalesBill, { ...by('invoiceDate'), cancelledAt:null },
      { netAmount:sum('netAmount'), totalProfit:sum('totalProfit') }),
    ReturnClaim.aggregate([{ $match:{ ...by('claimDate'), status:approved } },
      { $group:{ _id:'$returnType', totalAmount:sum('totalAmount'), profitImpact:sum('profitImpact') } }]),
    total(Expense, by('date'), { amount:sum('amount') }),
    total(StockAdjustment, by('createdAt'), { lossAmount:sum('lossAmount') })
  ]);
  return financialSummary([sales], credits.map(r=>({...r,returnType:r._id})), [expenses], [losses]);
}

// Totals cover the selected party and period, independent of page or row search.
export async function tradeTotals(sales, party, range) {
  const partyFilter = party ? { [sales?'customer':'company']:party } : {};
  const [bills, credits] = await Promise.all([
    total(sales?SalesBill:PurchaseBill, { ...partyFilter, ...(sales?{cancelledAt:null}:{}),
      ...(range?{[sales?'invoiceDate':'billDate']:range}:{}) }, { count:{$sum:1}, billed:sum('netAmount') }),
    total(ReturnClaim, { ...partyFilter, status:approved, returnType:sales?'sales_return':'purchase_return',
      ...(range?{claimDate:range}:{}) }, { returned:sum('totalAmount') })
  ]);
  const billed = round(bills.billed || 0), returned = round(credits.returned || 0);
  return { count:bills.count || 0, billed, returned, net:round(billed-returned) };
}
