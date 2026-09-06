import mongoose from 'mongoose';

/**
 * Detect whether the connected MongoDB supports multi-document transactions.
 * Transactions require a replica set (or sharded cluster). A plain local
 * `mongod` standalone does NOT support them, so in that environment we fall
 * back to sequential execution (same behaviour as before) instead of failing.
 */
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

/**
 * Run `work` inside an atomic transaction when MongoDB supports it.
 *
 * `work` receives the active `session` (or `null` in the standalone fallback)
 * and must pass it along to every read/write it performs, e.g. via
 * `Model.find().session(session)`, `doc.save({ session })` and
 * `Model.create(docs, { session })`.
 *
 * Any error thrown inside `work` aborts the transaction and rolls back every
 * write (bill, stock movement, ledger entry, balances) so the system never
 * ends up half-written.
 */
export const withTransaction = async (work) => {
  if (!supportsTransactions()) {
    console.warn('[DB] Standalone MongoDB detected (no replica set) - critical flows run sequentially, not atomically.');
    return work(null);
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

/** Apply an optional mongoose session to a query/builder when provided. */
export const withSession = (query, session) => (session ? query.session(session) : query);
