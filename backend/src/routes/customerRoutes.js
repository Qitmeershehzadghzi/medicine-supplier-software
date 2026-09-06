import express from 'express';
import { getCustomers, getCustomerById, createCustomer, updateCustomer } from '../controllers/customerController.js';
import { protect } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';

const router = express.Router();

router.use(protect);

router.get('/', getCustomers);
router.get('/:id', getCustomerById);
router.post('/', authorize('admin', 'biller'), createCustomer);
router.put('/:id', authorize('admin'), updateCustomer);

export default router;
