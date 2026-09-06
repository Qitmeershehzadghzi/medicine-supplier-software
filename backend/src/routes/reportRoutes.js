import express from 'express';
import {
  getDashboardSummary,
  getDailySalesReport,
  getFastSlowMovingReport
} from '../controllers/reportController.js';
import { protect } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';
import { ROLES } from '../config/constants.js';

const router = express.Router();

router.get('/dashboard-summary', protect, authorize(ROLES.ADMIN, ROLES.BILLER, ROLES.WAREHOUSE), getDashboardSummary);
router.get('/daily-sales', protect, authorize(ROLES.ADMIN), getDailySalesReport);
router.get('/fast-slow-moving', protect, authorize(ROLES.ADMIN), getFastSlowMovingReport);

export default router;
