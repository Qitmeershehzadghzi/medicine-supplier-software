import { withTransaction } from '../utils/withTransaction.js';
import { recordAudit } from '../services/auditService.js';
import express from 'express';
import User from '../models/User.js';
import { getWorkspaceAccount } from '../config/workspaceAccount.js';
import { protect } from '../middleware/authMiddleware.js';
import { authorize, staffRoles } from '../middleware/workspaceRoles.js';

const router = express.Router();
router.use(protect, authorize());
const publicFields = 'name email username workspaceRole isActive';
const view = user => ({ name: user.name, email: user.email, username: user.username, workspaceRole: user.workspaceRole, isActive: user.isActive });
const staffQuery = { workspaceRole: { $in: staffRoles } };
const invalid = (res, message, status = 400) => res.status(status).json({ message });
const validPassword = value => typeof value === 'string' && value.length >= 12 && Buffer.byteLength(value) <= 72;

router.get('/', async (req, res, next) => {
  try {
    res.json({ data: await User.find(staffQuery).select(publicFields).sort('name') });
  } catch (error) { next(error); }
});

router.post('/', async (req, res, next) => {
  try {
    const { name, email, username, password, workspaceRole } = req.body;
    if (![name, email, username].every(value => typeof value === 'string' && value.trim() && value.length <= 150)
      || !/^\S+@\S+\.\S+$/.test(email.trim()) || !/^[\w.-]+$/.test(username.trim())
      || !validPassword(password) || !staffRoles.includes(workspaceRole)) {
      return invalid(res, 'Enter a name, email, username, staff role and a password of 12 to 72 bytes.');
    }
    const owner = getWorkspaceAccount();
    if (email.trim().toLowerCase() === owner.email || username.trim().toLowerCase() === owner.username) {
      return invalid(res, 'That identity belongs to the workspace owner.', 409);
    }
    const user = await withTransaction(async session => {
      const [created] = await User.create([{ name, email, username, password, workspaceRole }], { session });
      await recordAudit({ actor: req.user._id, action: 'created', entity: 'staff', entityId: created._id, after: view(created) }, session);
      return created;
    });
    return res.status(201).json({ data: { _id: user._id, name: user.name, workspaceRole, isActive: user.isActive } });
  } catch (error) { return next(error); }
});

router.patch('/:id', async (req, res, next) => {
  try {
    const { isActive, password } = req.body;
    if (isActive === undefined && password === undefined) return invalid(res, 'Specify account status or a new password.');
    if (isActive !== undefined && typeof isActive !== 'boolean') return invalid(res, 'Invalid account status.');
    if (password !== undefined && !validPassword(password)) return invalid(res, 'Use a password of 12 to 72 bytes.');
    const user = await withTransaction(async session => {
      const account = await User.findOne({ _id: req.params.id, ...staffQuery }).session(session);
      if (!account) return null;
      const before = view(account);
      if (isActive !== undefined) account.isActive = isActive;
      if (password !== undefined) account.password = password;
      account.$inc('sessionVersion', 1);
      await account.save({ session });
      await recordAudit({ actor: req.user._id, action: password === undefined ? 'edited' : 'password reset',
        entity: 'staff', entityId: account._id, before, after: view(account) }, session);
      return account;
    });
    if (!user) return invalid(res, 'Staff account not found.', 404);
    return res.json({ data: { _id: user._id, name: user.name, workspaceRole: user.workspaceRole, isActive: user.isActive } });
  } catch (error) { return next(error); }
});

export default router;
