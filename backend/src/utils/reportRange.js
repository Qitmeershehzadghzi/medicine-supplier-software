const bad = message => Object.assign(new Error(message), { statusCode: 400 });
const dayMs = 86400000;

function midnight(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    throw bad('Enter a calendar date in YYYY-MM-DD format.');
  const utc = new Date(value + 'T00:00:00Z');
  if (!Number.isFinite(+utc) || utc.toISOString().slice(0,10) !== value)
    throw bad('Invalid calendar date.');
  return +utc - 5 * 3600000;
}

// Inclusive calendar days in Karachi, independent of the server timezone.
export function toDateFilter(startDate, endDate) {
  const filter = {};
  if (startDate) filter.$gte = new Date(midnight(startDate));
  if (endDate) filter.$lt = new Date(midnight(endDate) + dayMs);
  if (filter.$gte >= filter.$lt) throw bad('From must be on or before To.');
  return filter;
}

export function registerPage(value) {
  const page = Number(value || 1);
  if (!Number.isSafeInteger(page) || page < 1 || page > 1000000) throw bad('Invalid page.');
  return { skip: (page - 1) * 50, limit: 51 };
}

export function textFilter(value) {
  if (typeof value !== 'string' || value.length > 120) throw bad('Invalid search text.');
  return new RegExp(value.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
}
