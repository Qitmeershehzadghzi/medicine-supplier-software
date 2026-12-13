import LedgerEntry from '../models/LedgerEntry.js';
import Customer from '../models/Customer.js';
import Company from '../models/Company.js';
import SalesBill from '../models/SalesBill.js';
import { TRANSACTION_TYPES } from '../config/constants.js';
import { withSession } from '../utils/withTransaction.js';

export async function lockCustomerSales(customerId, session) {
  // Reconcile returns and invoice changes against the same customer snapshot,
  // including bonus-only changes that do not create a ledger entry.
  const result = await Customer.updateOne({ _id: customerId }, { $inc: { salesMutationVersion: 1 } }, { session, timestamps: false });
  if (!result.matchedCount) throw Object.assign(new Error('Customer not found.'), { statusCode: 404 });
}

/**
 * Record a Customer Ledger Transaction & update Customer current balance
 */
export const postCustomerTransaction = async ({
  customerId,
  transactionType,
  referenceNo,
  debit = 0, // Debit increases what customer owes us (e.g. Sales Bill)
  credit = 0, // Credit reduces what customer owes us (e.g. Cash Payment / Return)
  paymentMethod = 'none',
  chequeNumber = '',
  chequeDate = null,
  description = '',
  recordedBy = null,
  date = null,
  invoiceRevision = null,
  session = null
}) => {
  const customer = await withSession(Customer.findById(customerId), session);
  if (!customer) throw new Error('Customer not found');

  // New balance = current balance + debit - credit
  const newBalance = Math.round(((customer.currentBalance || 0) + Number(debit) - Number(credit)) * 100) / 100;
  customer.currentBalance = newBalance;
  const saveOptions = session ? { session } : {};
  await customer.save(saveOptions);

  const entry = await LedgerEntry.create([{
    partyType: 'customer',
    customer: customerId,
    transactionType,
    referenceNo,
    debit,
    credit,
    balanceAfter: newBalance,
    paymentMethod,
    chequeNumber,
    chequeDate,
    description,
    recordedBy,
    ...invoiceRevision,
    ...(date ? { date: new Date(date) } : {})
  }], session ? { session } : undefined);

  return { entry: entry[0], customer };
};

/**
 * Record a Company / Supplier Ledger Transaction
 */
export const postCompanyTransaction = async ({
  companyId,
  transactionType,
  referenceNo,
  debit = 0, // Debit reduces what we owe company (e.g. Payment made to company / Purchase Return)
  credit = 0, // Credit increases what we owe company (e.g. Purchase Bill inward)
  paymentMethod = 'none',
  chequeNumber = '',
  chequeDate = null,
  description = '',
  recordedBy = null,
  date = null,
  session = null
}) => {
  const company = await withSession(Company.findById(companyId), session);
  if (!company) throw new Error('Company not found');

  // Balance = current balance + credit - debit (positive = we owe company)
  const newBalance = Math.round(((company.currentBalance || 0) + Number(credit) - Number(debit)) * 100) / 100;
  company.currentBalance = newBalance;
  const saveOptions = session ? { session } : {};
  await company.save(saveOptions);

  const entry = await LedgerEntry.create([{
    partyType: 'company',
    company: companyId,
    transactionType,
    referenceNo,
    debit,
    credit,
    balanceAfter: newBalance,
    paymentMethod,
    chequeNumber,
    chequeDate,
    description,
    recordedBy,
    ...(date ? { date: new Date(date) } : {})
  }], session ? { session } : undefined);

  return { entry: entry[0], company };
};

/**
 * Apply a cash/credit payment against the OLDEST open credit sales bills of a
 * customer. This keeps each bill's `creditAmount` in sync with real
 * collections so the Aging Report buckets stay accurate. Does NOT change the
 * customer's `currentBalance` (the ledger post already does that).
 *
 * @returns {Promise<number>} the amount that was settled against open bills
 */
export const settleCustomerCreditBills = async (customerId, amount, session = null) => {
  let remaining = Math.round(Number(amount) * 100) / 100;
  if (!customerId || remaining <= 0) return 0;

  const unpaidBills = await withSession(
    SalesBill.find({
      customer: customerId,
      creditAmount: { $gt: 0 }
    }).select("creditAmount").sort({ invoiceDate: 1, createdAt: 1 }),
    session
  );

  let settledTotal = 0;
  const writes = [];
  for (const bill of unpaidBills) {
    if (remaining <= 0) break;

    const payAgainstBill = Math.min(bill.creditAmount, remaining);
    const creditAmount = Math.round((bill.creditAmount - payAgainstBill) * 100) / 100;
    writes.push({updateOne:{filter:{_id:bill._id,creditAmount:bill.creditAmount},update:{$set:{creditAmount}}}});

    remaining = Math.round((remaining - payAgainstBill) * 100) / 100;
    settledTotal += payAgainstBill;
  }

  if(writes.length){
    const result=await SalesBill.bulkWrite(writes,{session});
    if(result.matchedCount!==writes.length) throw Object.assign(new Error('Invoice balance changed. Retry payment.'),{statusCode:409});
  }
  return settledTotal;
};

/**
 * Customer Aging Report (Recovery Analysis: 1-15, 16-30, 30+ Days)
 */
export const calculateCustomerAging = async () => {
  const customers = await Customer.find({ isActive: true, currentBalance: { $gt: 0 } })
    .select('storeName ownerName phone routeArea creditLimit creditDays currentBalance');
  if (!customers.length) return [];
  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;
  const currentCutoff = new Date(now - 16 * day);
  const overdueCutoff = new Date(now - 31 * day);
  const balances = await SalesBill.aggregate([
    { $match: { customer: { $in: customers.map(customer => customer._id) }, creditAmount: { $gt: 0 } } },
    { $group: {
      _id: '$customer',
      current: { $sum: { $cond: [{ $gt: ['$invoiceDate', currentCutoff] }, '$creditAmount', 0] } },
      older: { $sum: { $cond: [{ $and: [
        { $lte: ['$invoiceDate', currentCutoff] }, { $gt: ['$invoiceDate', overdueCutoff] }
      ] }, '$creditAmount', 0] } },
      overdue: { $sum: { $cond: [{ $lte: ['$invoiceDate', overdueCutoff] }, '$creditAmount', 0] } }
    } }
  ]);
  const byCustomer = new Map(balances.map(balance => [String(balance._id), balance]));

  const agingReport = customers.map(customer => {
    const { current = 0, older: bucket16to30 = 0, overdue: bucket30Plus = 0 } = byCustomer.get(String(customer._id)) || {};
    let bucket0to15 = current;

    // Opening / unallocated balance (no linked bill) -> treat as current
    const sumBuckets = bucket0to15 + bucket16to30 + bucket30Plus;
    if (sumBuckets < customer.currentBalance) {
      bucket0to15 += Math.round((customer.currentBalance - sumBuckets) * 100) / 100;
    }

    return {
      customerId: customer._id,
      storeName: customer.storeName,
      ownerName: customer.ownerName,
      phone: customer.phone,
      routeArea: customer.routeArea,
      creditLimit: customer.creditLimit,
      creditDays: customer.creditDays,
      totalBalance: customer.currentBalance,
      isOverLimit: customer.currentBalance > customer.creditLimit,
      days0to15: Math.round(bucket0to15 * 100) / 100,
      days16to30: Math.round(bucket16to30 * 100) / 100,
      days30Plus: Math.round(bucket30Plus * 100) / 100,
      riskLevel: bucket30Plus > 0 ? 'HIGH' : bucket16to30 > 0 ? 'MEDIUM' : 'NORMAL'
    };
  });

  return agingReport.sort((a, b) => b.totalBalance - a.totalBalance);
};
