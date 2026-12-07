import express from 'express';
import { getPurchaseBills, getPurchaseBillById, createPurchaseBill } from '../controllers/purchaseController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = express.Router();

router.use(protect);

router.get('/', getPurchaseBills);
router.get('/:id', getPurchaseBillById);
router.post('/', createPurchaseBill);

export default router;
