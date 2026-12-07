import express from 'express';
import { getSalesBills, getSalesBillById, createSalesBill } from '../controllers/salesController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = express.Router();

router.use(protect);

router.get('/', getSalesBills);
router.get('/:id', getSalesBillById);
router.post('/', createSalesBill);

export default router;
