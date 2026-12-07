import { authorize } from '../middleware/workspaceRoles.js';
import express from 'express';
import { protect } from '../middleware/authMiddleware.js';
import { backupStatus, startBackup } from '../services/backupService.js';

const router = express.Router();
router.use(protect, authorize());

router.get('/', async (req, res, next) => {
  try {
    res.json({ data: await backupStatus() });
  } catch (error) { next(error); }
});

router.post('/', async (req, res, next) => {
  try {
    const { completion } = await startBackup();
    completion.catch(error => console.error('[Backup]', error.message));
    res.status(202).json({ message: 'Backup started.' });
  } catch (error) { next(error); }
});

export default router;
