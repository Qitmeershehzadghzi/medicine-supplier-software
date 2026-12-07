import { getWorkspaceAccount } from './workspaceAccount.js';

export function loginConfigMessage(env = process.env) {
  if (/cluster\.xxxxx\.mongodb\.net/i.test(env.MONGO_URI || '')) {
    return 'MONGO_URI still contains the example cluster address. Set your MongoDB connection string in backend/.env and restart the backend.';
  }
  if (!getWorkspaceAccount(env)) {
    return 'Owner email or username is missing. Complete backend/.env and restart the backend.';
  }
  if ((env.JWT_SECRET || '').length < 32) {
    return 'JWT_SECRET must be at least 32 characters. Update backend/.env and restart the backend.';
  }
  return null;
}
