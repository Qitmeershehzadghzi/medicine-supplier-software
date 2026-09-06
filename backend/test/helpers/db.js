import mongoose from 'mongoose';

const TEST_MONGO_URI = process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017';

/**
 * Connect to a dedicated, throw-away database and wipe any leftover data.
 * Each test file should use its OWN database name so files can run in
 * parallel without interfering with each other.
 */
export const connectTestDb = async (dbName) => {
  await mongoose.connect(`${TEST_MONGO_URI}/${dbName}`, {
    serverSelectionTimeoutMS: 3000
  });
  await mongoose.connection.dropDatabase();
  return mongoose.connection;
};

export const disconnectTestDb = async () => {
  try {
    await mongoose.connection.dropDatabase();
  } finally {
    await mongoose.disconnect();
  }
};

export const daysAgo = (days) => new Date(Date.now() - days * 24 * 60 * 60 * 1000);
export const daysFromNow = (days) => new Date(Date.now() + days * 24 * 60 * 60 * 1000);
