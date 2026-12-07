import { authorize } from '../middleware/workspaceRoles.js';
import express from 'express';
import { getInventoryBatches, getExpiryAlerts, getReorderAlerts, adjustDamagedStock } from '../controllers/inventoryController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = express.Router();

router.use(protect, authorize());

router.get('/batches', getInventoryBatches);
router.get('/expiry-alerts', getExpiryAlerts);
router.get('/reorder-alerts', getReorderAlerts);
router.post('/adjust-damaged', adjustDamagedStock);

export default router;
