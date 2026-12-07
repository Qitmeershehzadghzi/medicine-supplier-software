import { readFile } from 'node:fs/promises';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { backendEnvPath } from '../config/envPath.js';
import { DEFAULT_MONGO_URI } from '../config/db.js';
import { resetOwner } from '../services/resetOwnerService.js';

try {
  const env = dotenv.parse(await readFile(backendEnvPath));
  if (!env.OWNER_EMAIL?.trim() || !env.OWNER_USERNAME?.trim() || !env.OWNER_PASSWORD) {
    throw new Error('Set OWNER_EMAIL, OWNER_USERNAME and OWNER_PASSWORD in backend/.env before resetting.');
  }
  try {
    await mongoose.connect(env.MONGO_URI || DEFAULT_MONGO_URI, { serverSelectionTimeoutMS: 8000, autoIndex: false });
  } catch {
    throw new Error('Cannot connect to MongoDB. Check MONGO_URI in backend/.env.');
  }
  console.log((await resetOwner(env)) === 'created' ? 'Owner account created.' : 'Owner password reset. Previous sessions revoked.');
} catch (error) {
  const text = error.code === 'ENOENT' ? 'backend/.env is missing. Create it using backend/.env.example.'
    : error.code === 11000 ? 'The configured owner identity conflicts with an existing user.'
    : error.name === 'ValidationError' ? 'The configured owner fields failed validation. Check backend/.env.'
    : error.message;
  console.error('Owner reset failed:', text);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
