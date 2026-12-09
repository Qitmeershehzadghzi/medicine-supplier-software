import express from 'express';
import AuditEvent from '../models/AuditEvent.js';
import { protect } from '../middleware/authMiddleware.js';
import { authorize } from '../middleware/workspaceRoles.js';

const router = express.Router();
router.get('/', protect, authorize(), async (req, res, next) => {
  try {
    const query = typeof req.query.entity === 'string' && req.query.entity ? { entity: req.query.entity } : {};
    const page = Math.max(1, Math.min(10000, Number.parseInt(req.query.page, 10) || 1));
    const data = await AuditEvent.find(query).sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * 50).limit(51).populate('actor', 'name username').lean();
    res.json({ data: data.slice(0, 50), hasMore: data.length > 50 });
  } catch (error) { next(error); }
});

export default router;
