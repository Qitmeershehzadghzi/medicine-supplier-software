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

router.get('/customer/:customerId', getCustomerLedger);
router.get('/company/:companyId', getCompanyLedger);
router.get('/aging', getAgingReport);
router.post('/customer-payment', recordCustomerPayment);
router.post('/company-payment', recordCompanyPayment);

export default router;
