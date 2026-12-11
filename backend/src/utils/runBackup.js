import dotenv from 'dotenv';
import { backendEnvPath } from '../config/envPath.js';
import { startBackup } from '../services/backupService.js';

dotenv.config({ path: backendEnvPath, quiet: true });
try {
  const { completion } = await startBackup();
  const { name, offsite } = await completion;
  console.log('Backup completed:', name);
  if (offsite === 'failed') {
    console.error('The local archive is available. The offsite copy needs attention.');
    process.exitCode = 1;
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
