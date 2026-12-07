import mongoose from 'mongoose';

export const DEFAULT_MONGO_URI = 'mongodb://127.0.0.1:27017/medicine_supplier';

let pendingConnection;

export async function connectDB() {
  if (mongoose.connection.readyState === 1) return mongoose.connection;

  if (!pendingConnection) {
    mongoose.set('strictQuery', true);
    pendingConnection = mongoose.connect(process.env.MONGO_URI || DEFAULT_MONGO_URI, {
      serverSelectionTimeoutMS: 8000,
      autoIndex: process.env.NODE_ENV !== 'production' && !process.env.VERCEL
    }).finally(() => {
      pendingConnection = undefined;
    });
  }

  const client = await pendingConnection;
  return client.connection;
}
