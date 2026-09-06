import express from 'express';
import {
  getCustomerLedger,
  getCompanyLedger,
  getAgingReport,
  recordCustomerPayment,
  recordCompanyPayment
} from '../controllers/ledgerController.js';
import { protect } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';

const router = express.Router();

router.use(protect);

router.get('/customer/:customerId', getCustomerLedger);
router.get('/company/:companyId', getCompanyLedger);
router.get('/aging', getAgingReport);
router.post('/customer-payment', authorize('admin', 'biller', 'delivery'), recordCustomerPayment);
router.post('/company-payment', authorize('admin'), recordCompanyPayment);

export default router;
