import User from '../models/User.js';
import { ROLES } from './constants.js';

/**
 * Ensures that the Super Admin / Owner account defined in .env exists and is up-to-date in MongoDB.
 * Password will automatically be hashed by the User model's pre('save') hook.
 */
export const initOwner = async () => {
  try {
    const ownerEmail = (process.env.OWNER_EMAIL || 'qetmeer.dev@gmail.com').trim().toLowerCase();
    const ownerPassword = process.env.OWNER_PASSWORD || 'Sh@hz@dGh@zi1981';
    const ownerName = process.env.OWNER_NAME || 'Qetmeer Owner';
    const ownerUsername = (process.env.OWNER_USERNAME || 'qetmeer').trim().toLowerCase();

    let owner = await User.findOne({
      $or: [{ email: ownerEmail }, { username: ownerUsername }]
    }).select('+password');

    if (!owner) {
      owner = await User.create({
        name: ownerName,
        email: ownerEmail,
        username: ownerUsername,
        password: ownerPassword,
        role: ROLES.ADMIN,
        isActive: true,
        phone: '0300-0000000'
      });
      console.log(`[Init Owner] ✅ Super Admin created in DB: ${ownerEmail} (Username: ${ownerUsername})`);
    } else {
      let isModified = false;

      if (owner.role !== ROLES.ADMIN) {
        owner.role = ROLES.ADMIN;
        isModified = true;
      }
      if (!owner.isActive) {
        owner.isActive = true;
        isModified = true;
      }
      if (owner.email !== ownerEmail) {
        owner.email = ownerEmail;
        isModified = true;
      }
      if (owner.username !== ownerUsername) {
        owner.username = ownerUsername;
        isModified = true;
      }

      // Check if password needs updating
      const isPasswordSame = await owner.matchPassword(ownerPassword);
      if (!isPasswordSame) {
        owner.password = ownerPassword; // Will be hashed by pre-save hook
        isModified = true;
      }

      if (isModified) {
        await owner.save();
        console.log(`[Init Owner] 🔄 Super Admin account synced: ${ownerEmail}`);
      } else {
        console.log(`[Init Owner] 🛡️ Super Admin account verified: ${ownerEmail}`);
      }
    }
  } catch (error) {
    console.error('[Init Owner] ⚠️ Failed to initialize Super Admin account:', error.message);
  }
};
