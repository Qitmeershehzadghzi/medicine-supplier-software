import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { initOwner } from '../config/initOwner.js';
import { getWorkspaceAccount } from '../config/workspaceAccount.js';
import { getJwtSecret } from '../middleware/authMiddleware.js';

export async function login(req, res, next) {
  try {
    const identifier = String(req.body?.username || req.body?.email || '').trim().toLowerCase();
    const password = req.body?.password;
    if (!identifier || typeof password !== 'string' || !password) {
      return res.status(400).json({ success: false, message: 'Enter your email or username and password' });
    }

    const account = getWorkspaceAccount();
    if (!account) {
      return res.status(503).json({ success: false, message: 'Workspace account is not configured' });
    }
    const invalid = () => res.status(401).json({ success: false, message: 'Invalid sign-in credentials' });
    if (![account.email, account.username].includes(identifier)) return invalid();

    await initOwner();
    const user = await User.findOne({ ...account, isActive: true }).select('+password');
    if (!user || !await user.matchPassword(password)) return invalid();

    const token = jwt.sign({ id: String(user._id) }, getJwtSecret(), {
      expiresIn: process.env.JWT_EXPIRES_IN || '30d'
    });
    return res.json({
      success: true,
      data: { _id: user._id, name: user.name, email: user.email, username: user.username, token }
    });
  } catch (error) {
    return next(error);
  }
}

export function getMe(req, res) {
  return res.json({ success: true, data: req.user });
}
