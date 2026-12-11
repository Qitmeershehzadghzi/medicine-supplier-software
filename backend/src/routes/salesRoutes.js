import LedgerEntry from '../models/LedgerEntry.js';
import { authorize } from '../middleware/workspaceRoles.js';
import express from 'express';
import { getSalesBills, getSalesBillById, createSalesBill, cancelSalesBill, reviseSalesBill } from '../controllers/salesController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = express.Router();

router.use(protect);

router.get('/', authorize('operator', 'salesman'), getSalesBills);
router.get('/my-collections', authorize('salesman'), async (req, res, next) => {
  try {
    const data = await LedgerEntry.find({ recordedBy: req.user._id, partyType: 'customer', transactionType: 'payment_in' })
      .select('customer referenceNo date credit').populate('customer', 'storeName').sort({ date: -1 }).limit(250);
    res.json({ data });
  } catch (error) { next(error); }
});
router.get('/:id', authorize('operator', 'salesman'), getSalesBillById);
router.post('/', authorize('operator'), createSalesBill);
router.patch('/:id', authorize(), reviseSalesBill);
router.post('/:id/cancel', authorize(), cancelSalesBill);

export default router;
