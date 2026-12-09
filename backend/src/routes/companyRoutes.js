import { authorize } from '../middleware/workspaceRoles.js';
import express from 'express';
import { getCompanies, getCompanyById, createCompany, updateCompany } from '../controllers/companyController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = express.Router();

router.use(protect);

router.get('/', authorize('operator'), getCompanies);
router.get('/:id', authorize('operator'), getCompanyById);
router.post('/', authorize(), createCompany);
router.put('/:id', authorize(), updateCompany);

export default router;
