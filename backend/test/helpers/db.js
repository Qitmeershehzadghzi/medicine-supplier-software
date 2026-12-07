import mongoose from 'mongoose';
import { randomUUID } from 'node:crypto';

const TEST_MONGO_URI = process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017';
let ownedTestDatabase = null;

/**
 * Connect to a fresh UUID-named database owned only by this test run.
 * Never clear an existing database. Teardown only removes the generated database.
 */
export const connectTestDb = async (dbName) => {
  if (!/^pharma_test_[a-z]+$/.test(dbName)) throw new Error('Test database must use the pharma_test_ prefix');
  const isolatedName = `${dbName}_${randomUUID().replaceAll('-', '')}`;
  await mongoose.connect(TEST_MONGO_URI, {
    dbName: isolatedName,
    serverSelectionTimeoutMS: 3000
  });
  if (process.env.TEST_MONGO_URI && !/ReplicaSetWithPrimary|Sharded/i.test(mongoose.connection.getClient().topology.description.type)) {
    await mongoose.disconnect();
    throw new Error('TEST_MONGO_URI must point to a writable replica set or sharded deployment.');
  }
  ownedTestDatabase = isolatedName;
  return mongoose.connection;
};

export const disconnectTestDb = async () => {
  try {
    if (ownedTestDatabase && mongoose.connection.name === ownedTestDatabase) {
      await mongoose.connection.dropDatabase();
    }
  } finally {
    ownedTestDatabase = null;
    await mongoose.disconnect();
  }
};

export const daysAgo = (days) => new Date(Date.now() - days * 24 * 60 * 60 * 1000);
export const daysFromNow = (days) => new Date(Date.now() + days * 24 * 60 * 60 * 1000);
