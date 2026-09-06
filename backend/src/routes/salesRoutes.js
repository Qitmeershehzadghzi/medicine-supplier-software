import express from 'express';
import { getSalesBills, getSalesBillById, createSalesBill } from '../controllers/salesController.js';
import { protect } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';

const router = express.Router();

router.use(protect);

router.get('/', getSalesBills);
router.get('/:id', getSalesBillById);
router.post('/', authorize('admin', 'biller'), createSalesBill);

export default router;
