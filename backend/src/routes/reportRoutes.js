import { authorize } from '../middleware/workspaceRoles.js';
import express from 'express';
import {
  getDashboardSummary,
  getDailySalesReport,
  getFastSlowMovingReport
} from '../controllers/reportController.js';
import { protect } from '../middleware/authMiddleware.js';
import { getMonthlyActivity } from '../controllers/monthlyActivityController.js';

const router = express.Router();

router.get('/dashboard-summary', protect, authorize(), getDashboardSummary);
router.get('/daily-sales', protect, authorize(), getDailySalesReport);
router.get('/monthly-activity', protect, authorize(), getMonthlyActivity);
router.get('/fast-slow-moving', protect, authorize(), getFastSlowMovingReport);

export default router;
