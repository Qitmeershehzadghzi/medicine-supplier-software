import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { startBackup } from '../services/backupService.js';

dotenv.config();
const run = promisify(execFile);
const uri = process.env.TEST_MONGO_URI;
const localUri = /^(mongodb:\/\/(?:127\.0\.0\.1|localhost):\d+)(?:\/[^?]*)?(\?.*)?$/;
const target = localUri.exec(uri || '');
if (!target) throw new Error('Set TEST_MONGO_URI to the local test replica set, including its port.');

const id = randomUUID().replaceAll('-', '');
const sourceName = 'pharma_restore_source_' + id;
const destinationName = 'pharma_restore_check_' + id;
const directory = await mkdtemp(join(tmpdir(), 'pharmadistro-restore-'));
const client = new mongoose.mongo.MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
let source;
let destination;

async function counts(database) {
  const result = {};
  for (const { name } of await database.listCollections({ type: 'collection' }).toArray()) {
    result[name] = await database.collection(name).countDocuments();
  }
  return result;
}

try {
  await client.connect();
  const hello = await client.db('admin').command({ hello: 1 });
  if (!hello.setName || !hello.isWritablePrimary) throw new Error('Connect to a writable local test replica set.');
  source = client.db(sourceName);
  destination = client.db(destinationName);
  await source.collection('batches').insertMany([{ batchNumber: 'T1', boxes: 4 }, { batchNumber: 'T2', boxes: 2 }]);
  await source.collection('ledgerentries').insertOne({ debit: 20, credit: 0 });
  await source.createCollection('empty_collection');
  const expected = await counts(source);

  delete process.env.VERCEL;
  process.env.BACKUP_DIRECTORY = directory;
  delete process.env.BACKUP_OFFSITE_DIRECTORY;
  process.env.MONGO_URI = target[1] + '/' + sourceName + (target[2] || '');
  const { completion } = await startBackup();
  const { name, sizeBytes } = await completion;
  const config = join(directory, 'restore.yml');
  await writeFile(config, 'uri: ' + JSON.stringify(uri) + '\n', { mode: 0o600, flag: 'wx' });
  await run(process.env.MONGORESTORE_BINARY || 'mongorestore', [
    '--config', config, '--gzip', '--archive=' + join(directory, name), '--stopOnError',
    '--nsInclude=' + sourceName + '.*', '--nsFrom=' + sourceName + '.*', '--nsTo=' + destinationName + '.*'
  ], { timeout: 60000, windowsHide: true });

  const actual = await counts(destination);
  const collections = [...new Set([...Object.keys(expected), ...Object.keys(actual)])].sort();
  let mismatch = false;
  for (const name of collections) {
    console.log(name + ': expected ' + expected[name] + ', restored ' + actual[name]);
    mismatch ||= expected[name] !== actual[name];
  }
  if (mismatch) throw new Error('Restore document counts differ.');
  console.log('Restore drill passed (' + sizeBytes + ' bytes).');
} catch (error) {
  console.error('Restore drill failed: ' + (error.code === 'ENOENT' ? 'MongoDB Database Tools were not found.' : (error.stderr ? 'mongorestore failed. Check tool settings and permissions.' : error.message)));
  process.exitCode = 1;
} finally {
  try {
    if (destination?.databaseName === destinationName) await destination.dropDatabase();
    if (source?.databaseName === sourceName) await source.dropDatabase();
  } finally {
    await client.close();
    await rm(directory, { recursive: true, force: true });
  }
}
