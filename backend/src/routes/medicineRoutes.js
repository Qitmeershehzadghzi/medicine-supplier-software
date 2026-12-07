import express from 'express';
import { getMedicines, getMedicineById, getMedicineBatches, createMedicine, updateMedicine } from '../controllers/medicineController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = express.Router();

router.use(protect);

router.get('/', getMedicines);
router.get('/:id', getMedicineById);
router.get('/:id/batches', getMedicineBatches);
router.post('/', createMedicine);
router.put('/:id', updateMedicine);

export default router;
