import express from 'express';
import { getPurchaseBills, getPurchaseBillById, createPurchaseBill } from '../controllers/purchaseController.js';
import { protect } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';

const router = express.Router();

router.use(protect);

router.get('/', getPurchaseBills);
router.get('/:id', getPurchaseBillById);
router.post('/', authorize('admin', 'warehouse'), createPurchaseBill);

export default router;
