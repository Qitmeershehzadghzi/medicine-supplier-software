import express from 'express';
import { getReturnClaims, createSalesReturn, createPurchaseReturn } from '../controllers/returnController.js';
import { protect } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';

const router = express.Router();

router.use(protect);

router.get('/', getReturnClaims);
router.post('/sales-return', authorize('admin', 'biller'), createSalesReturn);
router.post('/purchase-return', authorize('admin', 'warehouse'), createPurchaseReturn);

export default router;
