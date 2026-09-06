import express from 'express';
import DeliverySheet from '../models/DeliverySheet.js';
import SalesBill from '../models/SalesBill.js';
import User from '../models/User.js';
import { protect } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';
import { postCustomerTransaction, settleCustomerCreditBills } from '../services/ledgerService.js';
import { withTransaction, withSession } from '../utils/withTransaction.js';
import { generateDocumentNumber } from '../utils/documentNumber.js';
import { DELIVERY_STATUSES, TRANSACTION_TYPES } from '../config/constants.js';

const router = express.Router();

router.use(protect);

// GET list of active delivery boys (for gate-pass assignment in warehouse UI)
router.get('/delivery-boys', authorize('admin', 'warehouse'), async (req, res, next) => {
  try {
    const boys = await User.find({ role: 'delivery', isActive: true })
      .select('name username phone')
      .sort({ name: 1 });
    res.json({ success: true, data: boys });
  } catch (error) {
    next(error);
  }
});

// GET all delivery sheets (a delivery boy only sees his own route sheets)
router.get('/sheets', async (req, res, next) => {
  try {
    const { date, deliveryBoyId, status } = req.query;
    const query = {};

    if (req.user?.role === 'delivery') {
      query.deliveryBoy = req.user._id;
    } else if (deliveryBoyId) {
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

    // A rider can only view his OWN gate-pass sheets
    if (req.user?.role === 'delivery' && String(sheet.deliveryBoy?._id || sheet.deliveryBoy) !== String(req.user._id)) {
      return res.status(403).json({ success: false, message: 'You can only view your own delivery sheets' });
    }

    res.json({ success: true, data: sheet });
  } catch (error) {
    next(error);
  }
});

// POST create delivery sheet (route gate pass)
router.post('/sheets', authorize('admin', 'warehouse'), async (req, res, next) => {
  try {
    const { deliveryBoyId, routeArea, invoiceIds, notes } = req.body;

    if (!deliveryBoyId || !routeArea || !invoiceIds?.length) {
      return res.status(400).json({ success: false, message: 'Delivery boy, route, and invoices required' });
    }

    const bills = await SalesBill.find({ _id: { $in: invoiceIds } })
      .populate('customer', 'storeName address phone');

    if (bills.length !== invoiceIds.length) {
      return res.status(400).json({ success: false, message: 'One or more selected invoices do not exist' });
    }

    const invoices = bills.map(bill => {
      // Only the OUTSTANDING credit amount is cash to be collected on delivery.
      // Fully cash-paid invoices are dispatched for goods only (Rs. 0 to collect)
      const cashToCollect = bill.paymentMode === 'credit' ? (bill.creditAmount || 0) : 0;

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

    const sheet = await DeliverySheet.create({
      sheetNumber,
      deliveryBoy: deliveryBoyId,
      routeArea,
      invoices,
      totalInvoicesCount: invoices.length,
      totalAmountToCollect,
      totalAmountCollected: 0,
      status: 'active',
      notes
    });

    // Mark bills as dispatched
    await SalesBill.updateMany(
      { _id: { $in: invoiceIds } },
      { $set: { deliveryStatus: DELIVERY_STATUSES.DISPATCHED, deliveryBoy: deliveryBoyId } }
    );

    res.status(201).json({ success: true, data: sheet });
  } catch (error) {
    next(error);
  }
});

// PUT mark delivery item status + record cash collected (auto-synced to ledger)
router.put('/sheets/:sheetId/items/:itemId', authorize('admin', 'delivery'), async (req, res, next) => {
  try {
    const { status, cashCollected, remarks } = req.body;
    const sheet = await DeliverySheet.findById(req.params.sheetId);
    if (!sheet) return res.status(404).json({ success: false, message: 'Delivery sheet not found' });

    const item = sheet.invoices.id(req.params.itemId);
    if (!item) return res.status(404).json({ success: false, message: 'Invoice item not found' });

    // A rider can only update his OWN gate-pass sheets (admin bypasses)
    if (req.user?.role === 'delivery' && String(sheet.deliveryBoy) !== String(req.user._id)) {
      return res.status(403).json({ success: false, message: 'You can only update your own delivery sheets' });
    }

    // Protect against double-posting: only the INCREASE in collected cash is new money
    const previouslyCollected = Number(item.cashCollected) || 0;
    const newlyCollected = Math.max(0, (Number(cashCollected) || 0) - previouslyCollected);

    item.status = status || item.status;
    item.cashCollected = Number(cashCollected) || 0;
    item.deliveryTime = new Date();
    item.remarks = remarks || item.remarks;

    // Recalculate sheet totals
    sheet.totalAmountCollected = sheet.invoices.reduce((sum, inv) => sum + (inv.cashCollected || 0), 0);

    const allFinished = sheet.invoices.every(
      inv => inv.status === DELIVERY_STATUSES.DELIVERED || inv.status === DELIVERY_STATUSES.CANCELLED
    );
    if (allFinished) sheet.status = 'completed';
    else if (sheet.invoices.some(inv => inv.status === DELIVERY_STATUSES.DELIVERED)) sheet.status = 'partial';

    const result = await withTransaction(async (session) => {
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
        await postCustomerTransaction({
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
      }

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
