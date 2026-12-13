import { exportChunk, toDateFilter, registerPage } from '../utils/reportRange.js';
import Expense from '../models/Expense.js';
import LedgerEntry from '../models/LedgerEntry.js';
import { TRANSACTION_TYPES } from '../config/constants.js';

const { SALE, PURCHASE, PAYMENT_IN, PAYMENT_OUT, INVOICE_REVISION } = TRANSACTION_TYPES;

export async function getMonthlyActivity(req, res, next) {
  try {
    const { month,startDate,endDate,kind } = req.query;
    if(kind && ![PAYMENT_IN,PAYMENT_OUT].includes(kind))return res.status(400).json({message:'Invalid payment type.'});
    if (startDate || endDate) {
      if(!startDate||!endDate) return res.status(400).json({message:'Both dates are required.'});
      if(req.query.exportAfter){
        const filter={date:toDateFilter(startDate,endDate),...(kind?{transactionType:kind}:{})};
        return res.json(await exportChunk(LedgerEntry.find(filter)
          .select('date referenceNo transactionType paymentMethod customer company debit credit invoicePaidChange description')
          .populate('customer','storeName').populate('company','name'),req.query.exportAfter,{date:-1,_id:-1}));
      }
      registerPage(req.query.page);
      return res.json({success:true,data:await cashPage(toDateFilter(startDate,endDate),Number(req.query.page||1),kind)});
    }
    if (typeof month !== 'string' || !/^20\d{2}-(0[1-9]|1[0-2])$/.test(month)) {
      return res.status(400).json({ success: false, message: 'Choose a valid month (YYYY-MM).' });
    }

    const [year, monthNumber] = month.split('-').map(Number);
    // Accounts use Pakistan calendar days, regardless of the server time zone.
    const date = {
      $gte: new Date(Date.UTC(year, monthNumber - 1, 1, -5)),
      $lt: new Date(Date.UTC(year, monthNumber, 1, -5))
    };
    if(req.query.page||kind){
      registerPage(req.query.page);
      return res.json({success:true,data:await cashPage(date,Number(req.query.page||1),kind)});
    }
    const [ledger, expenses] = await Promise.all([
      LedgerEntry.find({ date }).maxTimeMS(5000)
        .select('date referenceNo transactionType debit credit partyType customer company paymentMethod description invoicePaidChange')
        .populate('customer', 'storeName').populate('company', 'name').lean(),
      Expense.find({ date }).maxTimeMS(5000).select('date title amount paymentMode paidTo').lean()
    ]);
    const entries = ledger.map(entry => ({
      id: entry._id,
      date: entry.date,
      reference: entry.referenceNo,
      kind: entry.transactionType,
      party: entry.customer?.storeName || entry.company?.name || '',
      description: entry.description,
      method: entry.paymentMethod,
      debit: entry.debit,
      credit: entry.credit,
      moneyIn: entry.transactionType === INVOICE_REVISION ? Math.max(0, entry.invoicePaidChange || 0)
        : [SALE, PAYMENT_IN].includes(entry.transactionType) ? entry.credit || 0 : 0,
      moneyOut: entry.transactionType === INVOICE_REVISION ? Math.max(0, -(entry.invoicePaidChange || 0))
        : [PURCHASE, PAYMENT_OUT].includes(entry.transactionType) ? entry.debit || 0 : 0
    }));
    for (const expense of expenses) {
      entries.push({
        id: expense._id, date: expense.date, kind: 'expense', party: expense.paidTo,
        description: expense.title, method: expense.paymentMode, moneyIn: 0, moneyOut: expense.amount
      });
    }
    entries.sort((a, b) => b.date - a.date || String(b.id).localeCompare(String(a.id)));
    const totals = entries.reduce((sum, entry) => {
      sum.in += Math.round(entry.moneyIn * 100);
      sum.out += Math.round(entry.moneyOut * 100);
      return sum;
    }, { in: 0, out: 0 });

    res.json({ success: true, data: {
      entries, totals: { moneyIn: totals.in / 100, moneyOut: totals.out / 100, net: (totals.in - totals.out) / 100 }
    } });
  } catch (error) {
    next(error);
  }
}

// Sort and page in MongoDB. Only enrich the 25 visible entries with party names.
async function cashPage(date, page, kind) {
  const skip = (page - 1) * 25;
  const cents = expr => ({ $round: [{ $multiply: [expr,100] },0] });
  const flow = (types, field, sign) => ({ $cond: [
    { $eq:['$transactionType',INVOICE_REVISION] },
    { $max:[0,{ $multiply:[sign,{$ifNull:['$invoicePaidChange',0]}] }] },
    { $cond:[{ $in:['$transactionType',types] },field,0] }
  ] });
  const sort={date:-1,_id:-1};
  const match=kind?{date,transactionType:kind}:{date};
  const window=[{$match:match},{$sort:sort},{$limit:skip+25}];
  const [ledger, expenses, entriesPage]=await Promise.all([
    LedgerEntry.aggregate([{$match:match},{$group:{_id:null,count:{$sum:1},
      in:{$sum:cents(flow([SALE,PAYMENT_IN],'$credit',1))},
      out:{$sum:cents(flow([PURCHASE,PAYMENT_OUT],'$debit',-1))}}}]),
    kind ? [] : Expense.aggregate([{$match:{date}},{$group:{_id:null,count:{$sum:1},out:{$sum:cents('$amount')}}}]),
    LedgerEntry.aggregate([
      ...window,
      {$project:{date:1,reference:'$referenceNo',kind:'$transactionType',description:1,method:'$paymentMethod',
        customer:1,company:1,debit:1,credit:1,moneyIn:flow([SALE,PAYMENT_IN],'$credit',1),
        moneyOut:flow([PURCHASE,PAYMENT_OUT],'$debit',-1)}},
      ...(kind ? [] : [{$unionWith:{coll:Expense.collection.name,pipeline:[...window,
        {$project:{date:1,kind:{$literal:'expense'},party:'$paidTo',description:'$title',method:'$paymentMode',
          moneyIn:{$literal:0},moneyOut:'$amount'}}]}}]),
      {$sort:sort},{$skip:skip},{$limit:25}
    ])
  ]);
  const result={entries:entriesPage};
  const totals=ledger[0] || {count:0,in:0,out:0};
  totals.out+=expenses[0]?.out||0;
  totals.count+=expenses[0]?.count||0;
  await LedgerEntry.populate(result.entries,[
    {path:'customer',select:'storeName',options:{lean:true}},
    {path:'company',select:'name',options:{lean:true}}
  ]);
  const entries=result.entries.map(({_id,customer,company,...row})=>({
    ...row,id:_id,party:customer?.storeName||company?.name||row.party||''
  }));
  return {entries,count:totals.count,totals:{moneyIn:totals.in/100,moneyOut:totals.out/100,net:(totals.in-totals.out)/100}};
}
