import express from 'express';
import { getInventoryBatches, getExpiryAlerts, getReorderAlerts, adjustDamagedStock } from '../controllers/inventoryController.js';
import { protect } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';

const router = express.Router();

router.use(protect);

router.get('/batches', getInventoryBatches);
router.get('/expiry-alerts', getExpiryAlerts);
router.get('/reorder-alerts', getReorderAlerts);
router.post('/adjust-damaged', authorize('admin', 'warehouse'), adjustDamagedStock);

export default router;
