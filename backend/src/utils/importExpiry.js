export function parseImportExpiry(value) {
  let iso = value;
  const dayFirst = /^(\d{2})-(\d{2})-(\d{4})$/.exec(value);
  const monthFirst = /^(\d{2})-(\d{4})$/.exec(value);
  if (dayFirst) {
    iso = dayFirst[3] + '-' + dayFirst[2] + '-' + dayFirst[1];
  } else if (monthFirst) {
    const month = Number(monthFirst[1]);
    if (month < 1 || month > 12) return null;
    iso = new Date(Date.UTC(Number(monthFirst[2]), month, 0)).toISOString().slice(0, 10);
  } else if (/^\d{1,7}(?:\.\d+)?$/.test(value)) {
    const days = Math.floor(Number(value));
    if (days < 1 || days === 60 || days > 2958465) return null;
    const base = Date.UTC(1899, 11, days < 60 ? 31 : 30);
    iso = new Date(base + days * 86400000).toISOString().slice(0, 10);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const date = new Date(iso + 'T00:00:00.000Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === iso ? date : null;
}
