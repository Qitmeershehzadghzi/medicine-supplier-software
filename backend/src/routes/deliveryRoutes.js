import { recordAudit } from '../services/auditService.js';
import { authorize } from '../middleware/workspaceRoles.js';
import express from 'express';
import DeliverySheet from '../models/DeliverySheet.js';
import SalesBill from '../models/SalesBill.js';
import { protect } from '../middleware/authMiddleware.js';
import { postCustomerTransaction, settleCustomerCreditBills } from '../services/ledgerService.js';
import { withTransaction, withSession } from '../utils/withTransaction.js';
import { generateDocumentNumber } from '../utils/documentNumber.js';
import { DELIVERY_STATUSES, TRANSACTION_TYPES } from '../config/constants.js';

const router = express.Router();

router.use(protect, authorize());

// GET delivery sheets
router.get('/sheets', async (req, res, next) => {
  try {
    const { date, deliveryBoyId, status } = req.query;
    const query = {};

    if (deliveryBoyId) {
      query.deliveryBoy = deliveryBoyId;
    }

    if (date) {
      const d = new Date(date);
      const startOfDay = new Date(d.getFullYear(), d.getMonth(), d.getDate());
      const endOfDay = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
      query.date = { $gte: startOfDay, $lt: endOfDay };
    }
    if (status) query.status = status;

    const sheets = await DeliverySheet.find(query)
      .populate('deliveryBoy', 'name phone')
      .sort({ date: -1 });

    res.json({ success: true, data: sheets });
  } catch (error) {
    next(error);
  }
});

// GET single sheet with full invoice detail
router.get('/sheets/:id', async (req, res, next) => {
  try {
    const sheet = await DeliverySheet.findById(req.params.id)
      .populate('deliveryBoy', 'name phone')
      .populate('invoices.salesBill')
      .populate('invoices.customer');

    if (!sheet) return res.status(404).json({ success: false, message: 'Delivery sheet not found' });

    res.json({ success: true, data: sheet });
  } catch (error) {
    next(error);
  }
});

// POST create delivery sheet (route gate pass)
router.post('/sheets', async (req, res, next) => {
  try {
    const { routeArea, invoiceIds, notes } = req.body;
    const deliveryBoyId = req.user._id;

    if (!routeArea || !Array.isArray(invoiceIds) || !invoiceIds.length) {
      return res.status(400).json({ success: false, message: 'Route and invoices are required' });
    }

    const sheet = await withTransaction(async (session) => {
      const existing = await withSession(DeliverySheet.findOne({ 'invoices.salesBill': { $in: invoiceIds } }), session);
      if (existing) throw Object.assign(new Error('An invoice is already assigned to a delivery sheet'), { statusCode: 400 });
      const bills = await withSession(SalesBill.find({ _id: { $in: invoiceIds }, cancelledAt: null }).populate('customer', 'storeName address phone'), session);

      if (bills.length !== invoiceIds.length) {
        throw Object.assign(new Error('One or more selected invoices do not exist or are duplicated'), { statusCode: 400 });
      }

      const invoices = bills.map(bill => {
        // Only the OUTSTANDING credit amount is cash to be collected on delivery.
        // Fully cash-paid invoices are dispatched for goods only (Rs. 0 to collect)
        const cashToCollect = bill.creditAmount || 0;

        return {
          salesBill: bill._id,
          invoiceNumber: bill.invoiceNumber,
          customer: bill.customer._id,
          storeName: bill.customer.storeName,
          address: bill.customer.address,
          phone: bill.customer.phone,
          billAmount: bill.netAmount,
          cashToCollect,
          cashCollected: 0,
          status: DELIVERY_STATUSES.PENDING
        };
      });

      const totalAmountToCollect = invoices.reduce((sum, inv) => sum + inv.cashToCollect, 0);
      const sheetNumber = generateDocumentNumber('GS');

      const [sheet] = await DeliverySheet.create([{
        sheetNumber,
        deliveryBoy: deliveryBoyId,
        routeArea,
        invoices,
        totalInvoicesCount: invoices.length,
        totalAmountToCollect,
        totalAmountCollected: 0,
        status: 'active',
        notes
      }], { session });

      // Mark bills as dispatched
      await SalesBill.updateMany(
        { _id: { $in: invoiceIds } },
        { $set: { deliveryStatus: DELIVERY_STATUSES.DISPATCHED, deliveryBoy: deliveryBoyId } },
        { session }
      );

      await recordAudit({ actor: req.user._id, action: 'created', entity: 'dispatch', entityId: sheet._id, after: sheet.toObject() }, session);
      return sheet;
    });

    res.status(201).json({ success: true, data: sheet });
  } catch (error) {
    next(error);
  }
});

// PUT mark delivery item status + record cash collected (auto-synced to ledger)
router.put('/sheets/:sheetId/items/:itemId', async (req, res, next) => {
  try {
    const { status, cashCollected, remarks } = req.body;
    const result = await withTransaction(async session => {
      const sheet = await withSession(DeliverySheet.findById(req.params.sheetId), session);
      if (!sheet) throw Object.assign(new Error('Delivery sheet not found'), { statusCode: 404 });

      const item = sheet.invoices.id(req.params.itemId);
      if (!item) throw Object.assign(new Error('Invoice item not found'), { statusCode: 404 });

      const nextStatus = status || item.status;
      const nextCollected = cashCollected == null ? Number(item.cashCollected || 0) : Number(cashCollected);
      if (!['pending', 'dispatched', 'delivered', 'partial', 'cancelled'].includes(nextStatus)) throw Object.assign(new Error('Invalid delivery status'), { statusCode: 400 });
      if (!Number.isFinite(nextCollected) || nextCollected < Number(item.cashCollected || 0) || nextCollected > item.cashToCollect) throw Object.assign(new Error('Collection cannot decrease or exceed the assigned outstanding amount'), { statusCode: 400 });
      if (nextCollected > 0 && !['delivered', 'partial'].includes(nextStatus)) throw Object.assign(new Error('Cash collection requires delivered or partial status'), { statusCode: 400 });
      // Protect against double-posting: only the INCREASE in collected cash is new money
      const previouslyCollected = Number(item.cashCollected) || 0;
      const newlyCollected = Math.max(0, nextCollected - previouslyCollected);

      const original = sheet.toObject();
      item.status = status || item.status;
      item.cashCollected = nextCollected;
      item.deliveryTime = new Date();
      item.remarks = remarks || item.remarks;

      // Recalculate sheet totals
      sheet.totalAmountCollected = sheet.invoices.reduce((sum, inv) => sum + (inv.cashCollected || 0), 0);

      const allFinished = sheet.invoices.every(
        inv => inv.status === DELIVERY_STATUSES.DELIVERED || inv.status === DELIVERY_STATUSES.CANCELLED
      );
      if (allFinished) sheet.status = 'completed';
      else if (sheet.invoices.some(inv => inv.status === DELIVERY_STATUSES.DELIVERED)) sheet.status = 'partial';

      await sheet.save(session ? { session } : {});

      // Update the SalesBill delivery status
      const bill = await withSession(SalesBill.findById(item.salesBill), session);
      if (bill) {
        bill.deliveryStatus = item.status;
        await bill.save(session ? { session } : {});
      }

      // New cash collected on a delivered/partial order -> customer ledger +
      // settle against the customer's oldest open credit bills
      const collectsMoney = [DELIVERY_STATUSES.DELIVERED, DELIVERY_STATUSES.PARTIAL].includes(item.status);
      if (collectsMoney && newlyCollected > 0) {
        const { entry } = await postCustomerTransaction({
          customerId: item.customer,
          transactionType: TRANSACTION_TYPES.PAYMENT_IN,
          referenceNo: `COL-${sheet.sheetNumber}-${item.invoiceNumber}`,
          debit: 0,
          credit: newlyCollected,
          paymentMethod: 'cash',
          description: `Cash collected on delivery for Invoice #${item.invoiceNumber} (Gate Pass #${sheet.sheetNumber})`,
          recordedBy: req.user?._id,
          session
        });
        await settleCustomerCreditBills(item.customer, newlyCollected, session);
        await recordAudit({ actor: req.user._id, action: 'created', entity: 'payment', entityId: entry._id,
          before: { partyBalance: entry.balanceAfter + entry.credit }, after: entry.toObject() }, session);
      }

      await recordAudit({ actor: req.user._id, action: 'edited', entity: 'dispatch', entityId: sheet._id,
        before: original, after: sheet.toObject() }, session);
      return sheet;
    });

    res.json({
      success: true,
      message: 'Delivery item updated and cash collection synced to ledger',
      data: result
    });
  } catch (error) {
    next(error);
  }
});

export default router;
