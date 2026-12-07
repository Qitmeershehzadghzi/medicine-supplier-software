import { authorize } from '../middleware/workspaceRoles.js';
import express from 'express';
import { getReturnClaims, createSalesReturn, createPurchaseReturn } from '../controllers/returnController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = express.Router();

router.use(protect, authorize());

router.get('/', getReturnClaims);
router.post('/sales-return', createSalesReturn);
router.post('/purchase-return', createPurchaseReturn);

export default router;
