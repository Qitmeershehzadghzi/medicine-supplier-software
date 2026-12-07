import { authorize } from '../middleware/workspaceRoles.js';
import express from 'express';
import {
  getCustomerLedger,
  getCompanyLedger,
  getAgingReport,
  recordCustomerPayment,
  recordCompanyPayment
} from '../controllers/ledgerController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = express.Router();

router.use(protect);

router.get('/customer/:customerId', authorize(), getCustomerLedger);
router.get('/company/:companyId', authorize(), getCompanyLedger);
router.get('/aging', authorize(), getAgingReport);
router.post('/customer-payment', authorize('operator'), recordCustomerPayment);
router.post('/company-payment', authorize('operator'), recordCompanyPayment);

export default router;
