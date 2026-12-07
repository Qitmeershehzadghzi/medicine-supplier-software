import express from 'express';
import {
  getDashboardSummary,
  getDailySalesReport,
  getFastSlowMovingReport
} from '../controllers/reportController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = express.Router();

router.get('/dashboard-summary', protect, getDashboardSummary);
router.get('/daily-sales', protect, getDailySalesReport);
router.get('/fast-slow-moving', protect, getFastSlowMovingReport);

export default router;
