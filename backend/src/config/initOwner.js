import User from '../models/User.js';
import { getWorkspaceAccount } from './workspaceAccount.js';

export async function initOwner() {
  const account = getWorkspaceAccount();
  const password = process.env.OWNER_PASSWORD || '';
  if (!account || await User.exists(account) || password.length < 12 || Buffer.byteLength(password) > 72) return;

  try {
    await User.create({
      ...account,
      name: process.env.OWNER_NAME || 'Workspace Account',
      password
    });
  } catch (error) {
    // A concurrent startup may have created this exact account.
    if (error.code !== 11000 || !await User.exists(account)) throw error;
  }
}
