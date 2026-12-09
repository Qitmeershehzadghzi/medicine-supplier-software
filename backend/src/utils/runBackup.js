import dotenv from 'dotenv';
import { startBackup } from '../services/backupService.js';

dotenv.config();
try {
  const { completion } = await startBackup();
  const { name } = await completion;
  console.log('Backup completed:', name);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
