import mongoose from 'mongoose';

/**
 * Single-Database Policy:
 * The entire application (all 4 portals + backend) uses ONE MongoDB database:
 *   `medicine_supplier`
 * Override locally via MONGO_URI in backend/.env if required.
 */
export const DEFAULT_MONGO_URI = 'mongodb://127.0.0.1:27017/medicine_supplier';

export const connectDB = async () => {
  try {
    const mongoUri = process.env.MONGO_URI || DEFAULT_MONGO_URI;

    // Guard: never silently point the app at an unexpected database
    const dbName = (mongoUri.split('/').pop() || '').split('?')[0];
    if (dbName && dbName !== 'medicine_supplier') {
      console.warn(`[Database Warning] MONGO_URI points at database "${dbName}" (expected "medicine_supplier"). Using it anyway.`);
    }

    console.log(`[Database] Connecting to MongoDB at ${mongoUri}...`);

    mongoose.set('strictQuery', true);
    const conn = await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 5000,
      autoIndex: true
    });

    console.log(`[Database] MongoDB Connected: ${conn.connection.host} | DB: ${conn.connection.name}`);

    // Surface runtime DB errors (after initial connect) instead of crashing silently
    mongoose.connection.on('error', (err) => {
      console.error(`[Database Error] ${err.message}`);
    });
    mongoose.connection.on('disconnected', () => {
      console.warn('[Database Warning] MongoDB disconnected. Mongoose will attempt automatic reconnection.');
    });

    return conn;
  } catch (error) {
    console.error(`[Database Error] Connection failed: ${error.message}`);
    console.error('[Database Fatal] Check that MongoDB is running on 127.0.0.1:27017, then restart the server.');
    process.exit(1);
  }
};
