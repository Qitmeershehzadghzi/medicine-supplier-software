import {exportChunk} from '../utils/reportRange.js';
import { toDateFilter, registerPage, textFilter } from '../utils/reportRange.js';
import { recordAudit } from '../services/auditService.js';
import LedgerEntry from '../models/LedgerEntry.js';
import Customer from '../models/Customer.js';
import Company from '../models/Company.js';
import {
  postCustomerTransaction,
  postCompanyTransaction,
  settleCustomerCreditBills,
  calculateCustomerAging
} from '../services/ledgerService.js';
import { withTransaction } from '../utils/withTransaction.js';
import { generateDocumentNumber } from '../utils/documentNumber.js';
import { TRANSACTION_TYPES } from '../config/constants.js';

export const getCustomerLedger = async (req, res, next) => {
  try {
    const { customerId } = req.params;
    const { startDate, endDate } = req.query;

    const customer = await Customer.findById(customerId);
    if (!customer) return res.status(404).json({ success: false, message: 'Customer not found' });

    const query = { partyType: 'customer', customer: customerId };
    if (startDate || endDate) query.date = toDateFilter(startDate, endDate);

    if(req.query.page || req.query.view==='register'){
      if(req.query.search) {
        const rx=textFilter(req.query.search);
        query.$or=[{description:rx},{referenceNo:rx}];
      }
      const cursor=LedgerEntry.find(query).sort({date:1,createdAt:1,_id:1}).lean();
      if(req.query.exportAfter) return res.json(await exportChunk(cursor.select('date createdAt referenceNo description debit credit balanceAfter'),req.query.exportAfter,{date:1,createdAt:1,_id:1}));
      if(req.query.page){
        const {skip,limit}=registerPage(req.query.page);
        cursor.skip(skip).limit(limit);
      }
      const [rows, totals]=await Promise.all([cursor,req.query.summary==='1'
        ? LedgerEntry.aggregate([{$match:{...query,customer:customer._id}},
            {$group:{_id:null,count:{$sum:1},debit:{$sum:'$debit'},credit:{$sum:'$credit'}}}])
        : []]);
      return res.json({success:true,hasMore:!!req.query.page && rows.length>50,
        data:{currentBalance:customer.currentBalance,entries:req.query.page?rows.slice(0,50):rows,
          summary:req.query.summary==='1'?(totals[0]||{count:0,debit:0,credit:0}):undefined}});
    }
    const entries = await LedgerEntry.find(query)
      .populate('recordedBy', 'name')
      .sort({ date: 1, createdAt: 1 });

    res.json({
      success: true,
      data: {
        customer,
        currentBalance: customer.currentBalance,
        entries
      }
    });
  } catch (error) {
    next(error);
  }
};

export const getCompanyLedger = async (req, res, next) => {
  try {
    const { companyId } = req.params;
    const { startDate, endDate } = req.query;

    const company = await Company.findById(companyId);
    if (!company) return res.status(404).json({ success: false, message: 'Company not found' });

    const query = { partyType: 'company', company: companyId };
    if (startDate || endDate) query.date = toDateFilter(startDate, endDate);

    if(req.query.page || req.query.view==='register'){
      if(req.query.search) {
        const rx=textFilter(req.query.search);
        query.$or=[{description:rx},{referenceNo:rx}];
      }
      const cursor=LedgerEntry.find(query).sort({date:1,createdAt:1,_id:1}).lean();
      if(req.query.exportAfter) return res.json(await exportChunk(cursor.select('date createdAt referenceNo description debit credit balanceAfter'),req.query.exportAfter,{date:1,createdAt:1,_id:1}));
      if(req.query.page){
        const {skip,limit}=registerPage(req.query.page);
        cursor.skip(skip).limit(limit);
      }
      const [rows, totals]=await Promise.all([cursor,req.query.summary==='1'
        ? LedgerEntry.aggregate([{$match:{...query,company:company._id}},
            {$group:{_id:null,count:{$sum:1},debit:{$sum:'$debit'},credit:{$sum:'$credit'}}}])
        : []]);
      return res.json({success:true,hasMore:!!req.query.page && rows.length>50,
        data:{currentBalance:company.currentBalance,entries:req.query.page?rows.slice(0,50):rows,
          summary:req.query.summary==='1'?(totals[0]||{count:0,debit:0,credit:0}):undefined}});
    }
    const entries = await LedgerEntry.find(query)
      .populate('recordedBy', 'name')
      .sort({ date: 1, createdAt: 1 });

    res.json({
      success: true,
      data: {
        company,
        currentBalance: company.currentBalance,
        entries
      }
    });
  } catch (error) {
    next(error);
  }
};

export const getAgingReport = async (req, res, next) => {
  try {
    const report = await calculateCustomerAging();
    const totals = report.reduce(
      (acc, curr) => ({
        totalReceivable: acc.totalReceivable + curr.totalBalance,
        days0to15: acc.days0to15 + curr.days0to15,
        days16to30: acc.days16to30 + curr.days16to30,
        days30Plus: acc.days30Plus + curr.days30Plus,
        highRiskCount: acc.highRiskCount + (curr.riskLevel === 'HIGH' ? 1 : 0)
      }),
      { totalReceivable: 0, days0to15: 0, days16to30: 0, days30Plus: 0, highRiskCount: 0 }
    );

    res.json({
      success: true,
      data: {
        totals,
        customers: report
      }
    });
  } catch (error) {
    next(error);
  }
};

export const recordCustomerPayment = async (req, res, next) => {
  try {
    const {
      customerId,
      amount,
      paymentMethod = 'cash',
      chequeNumber,
      chequeDate,
      referenceNo,
      description
    } = req.body;

    if (!customerId || !Number.isFinite(Number(amount)) || Number(amount) <= 0) {
      return res.status(400).json({ success: false, message: 'Please provide valid customer and payment amount' });
    }

    const result = await withTransaction(async (session) => {
      const receiptNo = (referenceNo && referenceNo.trim())
        ? referenceNo.trim()
        : generateDocumentNumber('REC');

      const { entry, customer } = await postCustomerTransaction({
        customerId,
        transactionType: TRANSACTION_TYPES.PAYMENT_IN,
        referenceNo: receiptNo,
        debit: 0,
        credit: Number(amount),
        paymentMethod,
        chequeNumber,
        chequeDate,
        description: description || `Payment received via ${paymentMethod.toUpperCase()}`,
        recordedBy: req.user?._id,
        session
      });

      // Reduce the outstanding creditAmount on the customer's oldest open bills
      await settleCustomerCreditBills(customerId, Number(amount), session);

      await recordAudit({ actor: req.user._id, action: 'created', entity: 'payment', entityId: entry._id, before: { partyBalance: entry.balanceAfter - entry.debit + entry.credit }, after: entry.toObject() }, session);
      return { entry, customer, receiptNo };
    });

    res.status(201).json({
      success: true,
      message: `Payment of Rs. ${Number(amount).toLocaleString()} recorded successfully`,
      data: { entry: result.entry, customer: result.customer, receiptNo: result.receiptNo }
    });
  } catch (error) {
    next(error);
  }
};

export const recordCompanyPayment = async (req, res, next) => {
  try {
    const {
      companyId,
      amount,
      paymentMethod = 'bank_transfer',
      chequeNumber,
      chequeDate,
      referenceNo,
      description
    } = req.body;

    if (!companyId || !Number.isFinite(Number(amount)) || Number(amount) <= 0) {
      return res.status(400).json({ success: false, message: 'Please provide valid company and payment amount' });
    }

    const result = await withTransaction(async (session) => {
      const voucherNo = (referenceNo && referenceNo.trim())
        ? referenceNo.trim()
        : generateDocumentNumber('PAY');

      const { entry, company } = await postCompanyTransaction({
        companyId,
        transactionType: TRANSACTION_TYPES.PAYMENT_OUT,
        referenceNo: voucherNo,
        debit: Number(amount),
        credit: 0,
        paymentMethod,
        chequeNumber,
        chequeDate,
        description: description || `Payment made to company via ${paymentMethod.toUpperCase()}`,
        recordedBy: req.user?._id,
        session
      });

      await recordAudit({ actor: req.user._id, action: 'created', entity: 'payment', entityId: entry._id, before: { partyBalance: entry.balanceAfter - entry.credit + entry.debit }, after: entry.toObject() }, session);
      return { entry, company, voucherNo };
    });

    res.status(201).json({
      success: true,
      message: `Payment of Rs. ${Number(amount).toLocaleString()} to company recorded`,
      data: { entry: result.entry, company: result.company, voucherNo: result.voucherNo }
    });
  } catch (error) {
    next(error);
  }
};
