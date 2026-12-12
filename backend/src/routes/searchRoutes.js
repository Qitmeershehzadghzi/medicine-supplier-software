import express from 'express';
import { protect } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/workspaceRoles.js';
import Medicine from '../models/Medicine.js';
import Customer from '../models/Customer.js';
import SalesBill from '../models/SalesBill.js';

const router = express.Router();

router.get('/', protect, authorize('operator', 'salesman'), async (req, res, next) => {
  try {
    const query = req.query.q;
    if (typeof query !== 'string' || query.trim().length < 2 || query.length > 80) {
      return res.status(400).json({ success: false, message: 'Enter between 2 and 80 characters.' });
    }
    const match = { $regex: query.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
    const salesman = req.user.workspaceRole === 'salesman';
    const bills = { invoiceNumber: match, ...(salesman ? { biller: req.user._id } : {}) };
    const [medicines, stores, invoices] = await Promise.all([
      salesman ? [] : Medicine.find({ isActive: true, $or: [{ brandName: match }, { genericFormula: match }, { strength: match }] })
        .select('brandName strength genericFormula').sort({ brandName: 1, _id: 1 }).limit(5).maxTimeMS(3000).lean(),
      salesman ? [] : Customer.find({ isActive: true, $or: [{ storeName: match }, { ownerName: match }, { phone: match }] })
        .select('storeName routeArea').sort({ storeName: 1, _id: 1 }).limit(5).maxTimeMS(3000).lean(),
      SalesBill.find(bills).select('invoiceNumber invoiceDate customer cancelledAt').populate('customer', 'storeName')
        .sort({ invoiceDate: -1, _id: -1 }).limit(5).maxTimeMS(3000).lean()
    ]);
    res.json({ success: true, data: { medicines, stores, invoices } });
  } catch (error) { next(error); }
});

export default router;
