import { authorize } from '../middleware/workspaceRoles.js';
import express from 'express';
import { getCustomers, getCustomerById, createCustomer, updateCustomer } from '../controllers/customerController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = express.Router();

router.use(protect);

router.get('/', authorize('operator'), getCustomers);
router.get('/:id', authorize('operator'), getCustomerById);
router.post('/', authorize(), createCustomer);
router.put('/:id', authorize(), updateCustomer);

export default router;
