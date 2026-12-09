import { authorize } from '../middleware/workspaceRoles.js';
import express from 'express';
import { getPurchaseBills, getPurchaseBillById, createPurchaseBill } from '../controllers/purchaseController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = express.Router();

router.use(protect);

router.get('/', authorize('operator'), getPurchaseBills);
router.get('/:id', authorize('operator'), getPurchaseBillById);
router.post('/', authorize('operator'), createPurchaseBill);

export default router;
