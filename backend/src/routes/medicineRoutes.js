import express from 'express';
import { getMedicines, getMedicineById, getMedicineBatches, createMedicine, updateMedicine } from '../controllers/medicineController.js';
import { protect } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';

const router = express.Router();

router.use(protect);

router.get('/', getMedicines);
router.get('/:id', getMedicineById);
router.get('/:id/batches', getMedicineBatches);
router.post('/', authorize('admin', 'warehouse'), createMedicine);
router.put('/:id', authorize('admin'), updateMedicine);

export default router;
