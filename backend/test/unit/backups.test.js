import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile, readdir, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { backupStatus, dailyBackupDue, startBackup } from '../../src/services/backupService.js';

test('backup publishes a complete archive, blocks overlap, and prunes only expired app archives', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'pharmadistro-test-backup-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  delete process.env.VERCEL;
  delete process.env.BACKUP_OFFSITE_DIRECTORY;
  process.env.BACKUP_DIRECTORY = directory;
  process.env.MONGO_URI = 'mongodb://example.test/pharmadistro_test?replicaSet=rs0';
  const old = join(directory, 'pharmadistro-2020-01-01T00-00-00-000Z.archive.gz');
  await writeFile(old, 'old');
  await utimes(old, new Date(0), new Date(0));
  await writeFile(join(directory, 'unrelated.archive.gz'), 'leave alone');

  let release;
  const pending = new Promise(resolve => { release = resolve; });
  const job = await startBackup(async (_, args) => {
    assert.ok(args.includes('--db=pharmadistro_test'));
    const config = await readFile(args[1], 'utf8');
    assert.ok(config.includes('replicaSet=rs0'));
    await pending;
    const archive = args.find(arg => arg.startsWith('--archive=')).slice('--archive='.length);
    await writeFile(archive, 'new archive');
  });

  try {
    assert.equal((await backupStatus()).busy, true);
    await assert.rejects(startBackup(), /already running/);
  } finally {
    release();
  }
  const result = await job.completion;
  const files = await readdir(directory);
  assert.deepEqual(files.sort(), ['.backup-status.json', result.name, 'unrelated.archive.gz'].sort());
  const status = await backupStatus();
  assert.ok(status.lastBackupAt);
  assert.equal(status.busy, false);
  assert.equal(status.error, null);

  const failed = await startBackup(async () => { throw new Error('fail'); });
  await assert.rejects(failed.completion, /Backup failed/);
  assert.equal((await backupStatus()).busy, false);
  assert.match((await backupStatus()).error, /Backup failed/);
  assert.ok((await readdir(directory)).includes(result.name));
});

test('daily scheduling detects a missed 02:00 backup and does not repeat today', () => {
  const now = new Date(2026, 4, 7, 8, 30);
  assert.equal(dailyBackupDue(null, now), true);
  assert.equal(dailyBackupDue(new Date(2026, 4, 6, 4), now), true);
  assert.equal(dailyBackupDue(new Date(2026, 4, 7, 2, 5), now), false);
});

test('offsite copy records archive size and keeps a local backup if the copy fails', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'pharmadistro-offsite-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  delete process.env.VERCEL;
  process.env.BACKUP_DIRECTORY = join(directory, 'primary');
  process.env.BACKUP_OFFSITE_DIRECTORY = join(directory, 'offsite');
  process.env.MONGO_URI = 'mongodb://example.test/pharmadistro_test';
  const dump = (_, args) => writeFile(args.find(arg => arg.startsWith('--archive=')).slice(10), 'fake backup');
  const first = await (await startBackup(dump)).completion;
  assert.equal(first.offsite, 'copied');
  assert.equal(await readFile(join(process.env.BACKUP_OFFSITE_DIRECTORY, first.name), 'utf8'), 'fake backup');
  const firstStatus = await backupStatus();
  assert.equal(firstStatus.latest.sizeBytes, 11);
  assert.equal(firstStatus.history[0].state, 'success');
  assert.equal(firstStatus.history[0].sizeBytes, 11);

  process.env.BACKUP_OFFSITE_DIRECTORY = process.env.BACKUP_DIRECTORY;
  const second = await (await startBackup(dump)).completion;
  assert.equal(second.offsite, 'failed');
  const secondStatus = await backupStatus();
  assert.equal(secondStatus.history[0].state, 'warning');
  assert.equal(secondStatus.history.length, 2);
  assert.equal(await readFile(join(process.env.BACKUP_DIRECTORY, second.name), 'utf8'), 'fake backup');
  delete process.env.BACKUP_OFFSITE_DIRECTORY;
});

test('backup time is configurable and validates HH:mm', () => {
  const now = new Date(2026, 4, 7, 23, 10);
  const last = new Date(2026, 4, 7, 22, 1);
  assert.equal(dailyBackupDue(last, now, '22:00'), false);
  assert.equal(dailyBackupDue(last, now, '23:00'), true);
  assert.throws(() => dailyBackupDue(last, now, '25:00'), /HH:mm/);
});
