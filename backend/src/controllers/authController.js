import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { ROLES } from '../config/constants.js';

const JWT_FALLBACK_SECRET = 'pharma_super_secret_jwt_key_2026';

// Resolved lazily (NOT at module load) because this module is imported before
// dotenv.config() runs in server.js — process.env is not populated yet then.
const getJwtSecret = () => process.env.JWT_SECRET || JWT_FALLBACK_SECRET;

const generateToken = (id, role) => {
  return jwt.sign({ id, role }, getJwtSecret(), {
    expiresIn: process.env.JWT_EXPIRES_IN || '30d'
  });
};

const publicUser = (user) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  username: user.username,
  role: user.role,
  phone: user.phone,
  isActive: user.isActive
});

const EMAIL_RE = /^\S+@\S+\.\S+$/;

// ── POST /api/auth/register ─────────────────────────────────────────────────
export const register = async (req, res, next) => {
  try {
    let { name, email, username, password, role, phone } = req.body;

    // ── Validation ──
    if (!name || !String(name).trim()) {
      return res.status(400).json({ success: false, error: 'Name is required' });
    }
    if (!email || !EMAIL_RE.test(String(email).trim())) {
      return res.status(400).json({ success: false, error: 'A valid email address is required' });
    }
    if (!username || !String(username).trim()) {
      return res.status(400).json({ success: false, error: 'Username is required' });
    }
    if (!password || String(password).length < 6) {
      return res.status(400).json({ success: false, error: 'Password must be at least 6 characters long' });
    }
    if (role && !Object.values(ROLES).includes(role)) {
      return res.status(400).json({ success: false, error: `Role must be one of: ${Object.values(ROLES).join(', ')}` });
    }
    if (role === ROLES.ADMIN || role === 'admin') {
      return res.status(403).json({
        success: false,
        error: 'Admin/Owner registration is restricted. Only the system owner can log in.'
      });
    }

    email = String(email).trim().toLowerCase();
    username = String(username).trim().toLowerCase();

    const clash = await User.findOne({ $or: [{ email }, { username }] });
    if (clash) {
      const field = clash.email === email ? 'Email' : 'Username';
      return res.status(409).json({ success: false, error: `${field} is already registered` });
    }

    // Password is hashed by the User pre-save hook (bcrypt, 12 rounds)
    const user = await User.create({
      name: String(name).trim(),
      email,
      username,
      password: String(password),
      role: role || ROLES.BILLER,
      phone: phone ? String(phone).trim() : ''
    });

    res.status(201).json({
      success: true,
      message: 'Account registered successfully',
      data: {
        user: publicUser(user),
        token: generateToken(user._id, user.role)
      }
    });
  } catch (error) {
    next(error);
  }
};

// ── POST /api/auth/login ────────────────────────────────────────────────────
export const login = async (req, res, next) => {
  try {
    const { username, email, password, requiredRole } = req.body;
    const identifier = (username || email || '').toString().trim().toLowerCase();

    if (!identifier || !password) {
      return res.status(400).json({ success: false, error: 'Please provide username/email and password' });
    }

    const query = identifier.includes('@') ? { email: identifier } : { username: identifier };
    const user = await User.findOne(query).select('+password');

    if (!user) {
      return res.status(404).json({
        success: false,
        error: 'Account not found! You have not registered yet. Please Sign Up first.'
      });
    }

    const isMatch = await user.matchPassword(password);
    if (!isMatch) {
      return res.status(401).json({ success: false, error: 'Invalid password. Please check your credentials.' });
    }

    if (!user.isActive) {
      return res.status(403).json({ success: false, error: 'Your account has been deactivated' });
    }

    // Role-based Access Control for Login:
    // 1. Admin/Owner can log into ANY portal (universal access)
    // 2. Admin Portal is STRICTLY restricted to role 'admin' only
    // 3. Staff roles can only access their matching portal
    if (requiredRole) {
      if (requiredRole === 'admin' && user.role !== 'admin') {
        return res.status(403).json({
          success: false,
          error: 'Access Denied: Only the Owner/Super Admin can access this confidential ERP portal.'
        });
      }
      if (user.role !== 'admin' && user.role !== requiredRole) {
        return res.status(403).json({
          success: false,
          error: `Access Denied: Your account is "${user.role}", but this portal requires "${requiredRole}".`
        });
      }
    }

    return res.json({
      success: true,
      message: 'Login successful',
      data: {
        ...publicUser(user),
        token: generateToken(user._id, user.role)
      }
    });
  } catch (error) {
    next(error);
  }
};

// ── GET /api/auth/me (protected) ────────────────────────────────────────────
export const getMe = async (req, res) => {
  res.json({
    success: true,
    message: 'Current user profile',
    data: req.user
  });
};

// ── Admin-only user management ──────────────────────────────────────────────
export const getAllUsers = async (req, res, next) => {
  try {
    const users = await User.find({}).select('-password').sort({ createdAt: -1 });
    res.json({ success: true, data: users });
  } catch (error) {
    next(error);
  }
};

export const createUser = async (req, res, next) => {
  try {
    const { name, email, username, password, role, phone } = req.body;

    if (!name || !username || !password) {
      return res.status(400).json({ success: false, error: 'Name, username and password are required' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ success: false, error: 'Password must be at least 6 characters long' });
    }
    if (role && !Object.values(ROLES).includes(role)) {
      return res.status(400).json({ success: false, error: `Role must be one of: ${Object.values(ROLES).join(', ')}` });
    }
    if (email && !EMAIL_RE.test(String(email).trim())) {
      return res.status(400).json({ success: false, error: 'Please provide a valid email address' });
    }

    const uname = String(username).trim().toLowerCase();
    const clashQuery = email ? { $or: [{ username: uname }, { email: String(email).trim().toLowerCase() }] } : { username: uname };
    const userExists = await User.findOne(clashQuery);
    if (userExists) {
      return res.status(409).json({ success: false, error: 'Username or email already taken' });
    }

    const user = await User.create({
      name,
      username: uname,
      password,
      role: role || ROLES.BILLER,
      phone: phone || '',
      ...(email ? { email: String(email).trim().toLowerCase() } : {})
    });

    res.status(201).json({
      success: true,
      message: 'User created successfully',
      data: publicUser(user)
    });
  } catch (error) {
    next(error);
  }
};
