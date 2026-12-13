export function prepareStock(records) {
  return records.map(item => {
    const available = item.sellable;
    const active = item.isActive && item.company?.isActive;
    const level = item.reorderLevelBoxes;
    return {
      ...item,
      text: [item.brandName, item.genericFormula, item.strength, item.company?.name, item.storageLocation].join(' ').toLowerCase(),
      reorder: Boolean(active && Number.isFinite(level) && available <= level),
      empty: Boolean(active && available === 0),
      held: item.onHand > available,
      deficit: active && Number.isFinite(level) ? Math.max(0, level - available) : 0
    };
  }).sort((a,b) => (a.company?.name || '').localeCompare(b.company?.name || '') ||
    (a.company?._id || '').localeCompare(b.company?._id || ''));
}

export function stockCsv(rows) {
  const cell = value => {
    const s = String(value ?? '');
    return '"' + (/^\s*[=+@-]/.test(s) ? "'" : '') + s.replaceAll('"','""') + '"';
  };
  return ['Company,Medicine,Strength,Rack,On hand,Sellable,Reorder level,Boxes below level',
    ...rows.map(r => [r.company?.name, r.brandName, r.strength, r.storageLocation,
      r.onHand, r.sellable, r.reorderLevelBoxes, r.deficit].map(cell).join(','))
  ].join('\r\n');
}
