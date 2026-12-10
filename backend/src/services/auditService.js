import { isDeepStrictEqual } from 'node:util';
import AuditEvent from '../models/AuditEvent.js';
import { withSession, withTransaction } from '../utils/withTransaction.js';

export function recordAudit({ actor, action, entity, entityId, reason, before = null, after = null }, session) {
  return AuditEvent.create([{ actor, action, entity, entityId: String(entityId), reason, before, after }], { session });
}

export async function createAudited(model, values, actor, entity) {
  return withTransaction(async session => {
    const [record] = await model.create([values], { session });
    await recordAudit({ actor, entity, action: 'created', entityId: record._id, after: record.toObject() }, session);
    return record;
  });
}

export async function updateAudited(model, id, values, actor, entity) {
  return withTransaction(async session => {
    const previous = await withSession(model.findById(id).lean(), session);
    if (!previous) return null;
    const record = await model.findByIdAndUpdate(id, { $set: values }, { returnDocument: 'after', runValidators: true, session });
    const after = record.toObject();
    const action = entity === 'medicine' && !isDeepStrictEqual(previous.pricing, after.pricing) ? 'rates changed' : 'edited';
    await recordAudit({ actor, entity, action, entityId: id, before: previous, after }, session);
    return record;
  });
}
