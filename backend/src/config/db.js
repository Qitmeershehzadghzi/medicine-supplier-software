import mongoose from 'mongoose';

/**
 * Single-Database Policy:
 * The entire application (all 4 portals + backend) uses ONE MongoDB database:
 *   `medicine_supplier`
 * Override locally or in Vercel via MONGO_URI environment variable.
 */
export const DEFAULT_MONGO_URI = 'mongodb://127.0.0.1:27017/medicine_supplier';

let cachedConnection = null;

export const connectDB = async () => {
  // If already connected (e.g. across serverless warm invocations), reuse connection
  if (mongoose.connection.readyState >= 1) {
    return mongoose.connection;
  }

  if (cachedConnection) {
    return cachedConnection;
  }

  try {
    const mongoUri = process.env.MONGO_URI || DEFAULT_MONGO_URI;

    const dbName = (mongoUri.split('/').pop() || '').split('?')[0];
    if (dbName && dbName !== 'medicine_supplier') {
      console.warn(`[Database Warning] MONGO_URI points at database "${dbName}" (expected "medicine_supplier").`);
    }

    console.log(`[Database] Connecting to MongoDB...`);

    mongoose.set('strictQuery', true);
    cachedConnection = await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 8000,
      autoIndex: process.env.NODE_ENV !== 'production' && !process.env.VERCEL
    });

    console.log(`[Database] MongoDB Connected: ${cachedConnection.connection.host} | DB: ${cachedConnection.connection.name}`);

    mongoose.connection.on('error', (err) => {
      console.error(`[Database Error] ${err.message}`);
    });
    mongoose.connection.on('disconnected', () => {
      console.warn('[Database Warning] MongoDB disconnected.');
    });

    return cachedConnection;
  } catch (error) {
    console.error(`[Database Error] Connection failed: ${error.message}`);
    // Do NOT exit process in serverless (Vercel) environment
    if (!process.env.VERCEL && process.env.NODE_ENV !== 'production') {
      console.error('[Database Fatal] Check that MongoDB is running on 127.0.0.1:27017, then restart the server.');
      process.exit(1);
    }
    throw error;
  }
};
