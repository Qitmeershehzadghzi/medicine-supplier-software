import { staffRoles } from './workspaceRoles.js';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { getWorkspaceAccount } from '../config/workspaceAccount.js';

export function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('Configure JWT_SECRET with at least 32 random characters');
  }
  return secret;
}

export async function protect(req, res, next) {
  const token = req.headers.authorization?.match(/^Bearer (\S+)$/i)?.[1];
  const account = getWorkspaceAccount();
  if (!token || !account) {
    return res.status(401).json({ success: false, message: 'Workspace sign-in required' });
  }

  let id, version;
  try {
    ({ id, version } = jwt.verify(token, getJwtSecret()));
  } catch {
    return res.status(401).json({ success: false, message: 'Invalid or expired session' });
  }
  if (typeof id !== 'string' || !/^[a-f0-9]{24}$/i.test(id)) {
    return res.status(401).json({ success: false, message: 'Invalid session' });
  }

  try {
    const owner = await User.findOne({ ...account, _id: id, isActive: true })
      .select('name email username phone isActive workspaceRole sessionVersion');
    if (owner && !owner.workspaceRole) {
      const currentVersion = owner.sessionVersion ?? 0;
      if (version === currentVersion || (version === undefined && currentVersion === 0)) {
        req.user = { ...(owner.toObject?.() ?? owner), workspaceRole: 'owner' };
      }
    } else if (!owner && Number.isSafeInteger(version)) {
      req.user = await User.findOne({ _id: id, isActive: true, workspaceRole: { $in: staffRoles }, sessionVersion: version })
        .select('name email username phone isActive workspaceRole');
    }
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Workspace sign-in required' });
    }
    return next();
  } catch (error) {
    return next(error);
  }
}
