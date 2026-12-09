import { authorize } from '../middleware/workspaceRoles.js';
import express from 'express';
import { protect } from '../middleware/authMiddleware.js';
import { importTemplates } from '../utils/importCsv.js';
import { confirmImport, previewImport } from '../services/importService.js';

const router = express.Router();
router.use(protect, authorize());

router.get('/templates/:kind', (req, res) => {
  const { kind } = req.params;
  if (!Object.hasOwn(importTemplates, kind)) return res.sendStatus(404);
  res.attachment(`pharmadistro-${kind}.csv`).type('text/csv').send(importTemplates[kind].join(',') + '\r\n');
});

router.post('/:kind/preview', async (req, res, next) => {
  try {
    res.json({ data: await previewImport(req.params.kind, req.body.source, req.user._id) });
  } catch (error) { next(error); }
});

router.post('/:kind/confirm', async (req, res, next) => {
  try {
    res.status(201).json({ data: await confirmImport(req.params.kind, req.body.source, req.body.token, req.user._id, req.body.addToExisting) });
  } catch (error) { next(error); }
});

export default router;
