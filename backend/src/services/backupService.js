import { execFile } from 'node:child_process';
import { copyFile, mkdir, open, readFile, readdir, realpath, rename, rm, stat, writeFile } from 'node:fs/promises';
import { isAbsolute, join, relative } from 'node:path';
import { promisify } from 'node:util';
import { DEFAULT_MONGO_URI } from '../config/db.js';

const run = promisify(execFile);
const retentionMs = 30 * 24 * 60 * 60 * 1000;
const archiveName = /^pharmadistro-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z\.archive\.gz$/;
const message = (text, statusCode) => Object.assign(new Error(text), { statusCode });
const missing = error => { if (error.code !== 'ENOENT') throw error; return null; };

function backupDirectory() {
  const directory = process.env.BACKUP_DIRECTORY;
  if (process.env.VERCEL || !directory || !isAbsolute(directory)) {
    throw message('Configure an absolute BACKUP_DIRECTORY on a persistent host.', 503);
  }
  return directory;
}

async function backups(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const archives = await Promise.all(entries.filter(entry => entry.isFile() && archiveName.test(entry.name)).map(async entry => {
    const info = await stat(join(directory, entry.name)).catch(missing);
    return info ? { name: entry.name, createdAt: info.mtime, sizeBytes: info.size } : null;
  }));
  return archives.filter(Boolean).sort((a, b) => b.createdAt - a.createdAt);
}

async function readStatus(directory) {
  const content = await readFile(join(directory, '.backup-status.json'), 'utf8').catch(missing);
  return content ? JSON.parse(content) : {};
}

async function recordStatus(directory, entry) {
  const status = join(directory, '.backup-status.json');
  const temporary = status + '.partial';
  const prior = await readStatus(directory);
  await writeFile(temporary, JSON.stringify({ error: entry.error, history: [entry, ...(prior.history || [])].slice(0, 30) }), { mode: 0o600 });
  await rename(temporary, status);
}

export async function backupStatus() {
  if (!process.env.BACKUP_DIRECTORY || process.env.VERCEL) return { configured: false };
  const directory = backupDirectory();
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const [latest] = await backups(directory);
  const job = await readStatus(directory);
  const busy = Boolean(await stat(join(directory, '.backup.lock')).catch(missing));
  return { configured: true, latest: latest || null, lastBackupAt: latest?.createdAt || null,
    busy, error: job.error || null, history: job.history || [] };
}

export async function startBackup(dump = run) {
  const directory = backupDirectory();
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const lockPath = join(directory, '.backup.lock');
  let lock;
  try {
    lock = await open(lockPath, 'wx', 0o600);
  } catch (error) {
    if (error.code === 'EEXIST') throw message('A backup is already running.', 409);
    throw error;
  }

  return { completion: finishBackup(directory, lock, lockPath, dump) };
}

async function prune(directory, name) {
  for (const archive of await backups(directory)) {
    if (archive.name !== name && Date.now() - archive.createdAt.getTime() > retentionMs) {
      await rm(join(directory, archive.name), { force: true });
    }
  }
}

async function publishOffsite(directory, name) {
  const offsite = process.env.BACKUP_OFFSITE_DIRECTORY;
  if (!offsite) return false;
  if (!isAbsolute(offsite)) throw new Error('Offsite path must be absolute');
  await mkdir(offsite, { recursive: true, mode: 0o700 });
  if (!relative(await realpath(directory), await realpath(offsite))) throw new Error('Offsite and primary paths must differ');

  const destination = join(offsite, name);
  const temporary = destination + '.partial';
  try {
    await copyFile(join(directory, name), temporary);
    await rename(temporary, destination);
    await prune(offsite, name);
  } finally {
    await rm(temporary, { force: true });
  }
  return true;
}

async function finishBackup(directory, lock, lockPath, dump) {
  const startedAt = new Date();
  const name = 'pharmadistro-' + startedAt.toISOString().replace(/[:.]/g, '-') + '.archive.gz';
  const temporaryArchive = join(directory, name + '.partial');
  const config = join(directory, '.mongodump-config.yml');
  let sizeBytes = null;
  let published = false;

  try {
    const uri = process.env.MONGO_URI || DEFAULT_MONGO_URI;
    const database = /\/(\w[\w-]*)(?:\?|$)/.exec(uri.split('://')[1] || '')?.[1];
    if (!database) throw message('MONGO_URI must include the database name.', 503);
    await writeFile(config, 'uri: ' + JSON.stringify(uri) + '\n', { mode: 0o600, flag: 'wx' });
    await dump(process.env.MONGODUMP_BINARY || 'mongodump', [
      '--config', config, '--db=' + database, '--archive=' + temporaryArchive, '--gzip'
    ], { timeout: 45 * 60 * 1000, windowsHide: true, maxBuffer: 1024 * 1024 });
    sizeBytes = (await stat(temporaryArchive)).size;
    if (!sizeBytes) throw new Error('The database dump is empty.');
    await rename(temporaryArchive, join(directory, name));
    published = true;
    await prune(directory, name);

    let offsite = process.env.BACKUP_OFFSITE_DIRECTORY ? 'failed' : 'disabled';
    let error = null;
    try {
      if (await publishOffsite(directory, name)) offsite = 'copied';
    } catch {
      error = 'Local backup saved. The offsite copy or offsite retention failed. Check the configured folder.';
    }
    await recordStatus(directory, { startedAt, finishedAt: new Date(), name, sizeBytes,
      state: error ? 'warning' : 'success', offsite, error });
    return { name, sizeBytes, offsite };
  } catch (error) {
    const failure = published ? 'Local backup saved, but backup maintenance failed.'
      : error.code === 'ENOENT' ? 'MongoDB Database Tools were not found or did not create an archive.'
      : error.statusCode ? error.message : 'Backup failed. Check MongoDB connectivity and permissions on the backup directory.';
    await recordStatus(directory, { startedAt, finishedAt: new Date(), name: published ? name : null,
      sizeBytes: published ? sizeBytes : null, state: published ? 'warning' : 'failed', offsite: 'not run', error: failure });
    throw message(failure, 503);
  } finally {
    try {
      await rm(config, { force: true });
      await rm(temporaryArchive, { force: true });
    } finally {
      await lock.close();
      await rm(lockPath, { force: true });
    }
  }
}

export function dailyBackupDue(lastBackup, now = new Date(), time = process.env.BACKUP_TIME || '02:00') {
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error('BACKUP_TIME must be a 24-hour time in HH:mm format.');
  const [hour, minute] = time.split(':').map(Number);
  const scheduled = new Date(now);
  scheduled.setHours(hour, minute, 0, 0);
  if (now < scheduled) scheduled.setDate(scheduled.getDate() - 1);
  return !lastBackup || new Date(lastBackup) < scheduled;
}

export function startDailyBackups() {
  if (process.env.BACKUP_DAILY === 'false' || !process.env.BACKUP_DIRECTORY) return;
  let running = false;
  async function tick() {
    if (running) return;
    running = true;
    try {
      const status = await backupStatus();
      if (status.configured && !status.busy && dailyBackupDue(status.lastBackupAt)) {
        const { completion } = await startBackup();
        await completion;
      }
    } catch (error) {
      console.error('[Backup]', error.message);
    } finally { running = false; }
  }
  void tick();
  setInterval(tick, 5 * 60 * 1000).unref();
}
