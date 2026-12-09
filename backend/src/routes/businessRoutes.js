import { createHash } from 'node:crypto';
import { withTransaction } from '../utils/withTransaction.js';
import { recordAudit } from '../services/auditService.js';
import { authorize } from '../middleware/workspaceRoles.js';
import express from 'express';
import BusinessProfile from '../models/BusinessProfile.js';
import { protect } from '../middleware/authMiddleware.js';
import { validateBusinessProfile } from '../utils/businessProfile.js';

const router = express.Router();
router.use(protect);

router.get('/', authorize('operator', 'salesman'), async (req, res, next) => {
  try {
    const data = await BusinessProfile.findById('business').select('name address phone license logo').lean();
    res.json({ data });
  } catch (error) { next(error); }
});

router.put('/', authorize(), async (req, res, next) => {
  try {
    const profile = validateBusinessProfile(req.body);
    const data = await withTransaction(async session => {
      const summary = value => value ? { name: value.name, address: value.address, phone: value.phone,
        license: value.license, logoHash: value.logo ? createHash('sha256').update(value.logo).digest('hex') : null } : null;
      const previous = await BusinessProfile.findById('business').session(session);
      const saved = await BusinessProfile.findByIdAndUpdate('business', profile, {
        new: true, upsert: true, runValidators: true, session
      }).select('name address phone license logo');
      await recordAudit({ actor: req.user._id, action: previous ? 'edited' : 'created', entity: 'business profile',
        entityId: 'business', before: summary(previous), after: summary(saved) }, session);
      return saved;
    });
    res.json({ data });
  } catch (error) { next(error); }
});

export default router;
