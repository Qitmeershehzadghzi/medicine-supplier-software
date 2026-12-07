import mongoose from 'mongoose';


const supportsTransactions = () => {
  try {
    const topology = mongoose?.connection?.getClient?.()?.topology;
    if (!topology) return false; // Not connected yet -> play it safe
    const type = topology?.description?.type || '';
    return /ReplicaSet|Sharded/i.test(type);
  } catch (err) {
    return false;
  }
};


export const withTransaction = async (work) => {
  if (!supportsTransactions()) {
    throw Object.assign(new Error('Billing and payments require MongoDB replica set or Atlas for safe stock and ledger updates.'), { statusCode: 503 });
  }

  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
};


export const withSession = (query, session) => (session ? query.session(session) : query);
