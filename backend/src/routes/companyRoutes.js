import express from 'express';
import { getCompanies, getCompanyById, createCompany, updateCompany } from '../controllers/companyController.js';
import { protect } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/roleMiddleware.js';

const router = express.Router();

router.use(protect);

router.get('/', getCompanies);
router.get('/:id', getCompanyById);
router.post('/', authorize('admin', 'warehouse'), createCompany);
router.put('/:id', authorize('admin'), updateCompany);

export default router;
