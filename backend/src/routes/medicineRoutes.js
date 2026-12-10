import { authorize } from '../middleware/workspaceRoles.js';
import express from 'express';
import { getMedicines, getMedicineById, getMedicineBatches, getMedicineStock, createMedicine, updateMedicine } from '../controllers/medicineController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = express.Router();

router.use(protect);

router.get('/', authorize('operator'), getMedicines);
router.get('/:id', authorize('operator'), getMedicineById);
router.get('/:id/stock', authorize(), getMedicineStock);
router.get('/:id/batches', authorize('operator'), getMedicineBatches);
router.post('/', authorize(), createMedicine);
router.put('/:id', authorize(), updateMedicine);

export default router;
