import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import { getWorkspaceAccount } from '../config/workspaceAccount.js';

export async function resetOwner(env) {
  const account = getWorkspaceAccount(env);
  if (!account || !/^\S+@\S+\.\S+$/.test(account.email)) throw new Error('Set OWNER_EMAIL and OWNER_USERNAME in backend/.env.');
  const password = env.OWNER_PASSWORD || '';
  if (password.length < 12 || Buffer.byteLength(password) > 72) {
    throw new Error('OWNER_PASSWORD must contain at least 12 characters and at most 72 UTF-8 bytes.');
  }

  const candidates = await User.find({ $or: [{ email: account.email }, { username: account.username }] }).limit(2);
  const existing = candidates[0];
  if (candidates.length > 1 || (existing && (
    existing.email !== account.email || existing.username !== account.username || existing.workspaceRole
  ))) {
    throw new Error('The configured owner identity conflicts with an existing user. Check both OWNER_EMAIL and OWNER_USERNAME.');
  }
  if (!existing) {
    await User.create({ ...account, name: env.OWNER_NAME || 'Workspace Account', password, isActive: true });
    return 'created';
  }

  // The password validator above applies to plaintext. This atomic update stores the hash and revokes sessions together.
  const hash = await bcrypt.hash(password, 12);
  const result = await User.updateOne({ _id: existing._id, ...account, workspaceRole: null }, {
    $set: { password: hash, isActive: true },
    $inc: { sessionVersion: 1 }
  });
  if (!result.matchedCount) throw new Error('The owner account changed during the reset. Verify its identity and retry.');
  return 'reset';
}
