export const importTemplates = {
  stock: ['company', 'medicine', 'batchNumber', 'expiryDate', 'quantity', 'purchaseRate', 'mrp'],
  stores: ['storeName', 'phone', 'address', 'routeArea', 'openingBalance'],
  companies: ['name', 'code', 'phone', 'address', 'openingPayable'],
  medicines: ['brandName', 'genericFormula', 'company', 'boxesPerCarton', 'costPerBox', 'tradePrice', 'mrp']
};

export function parseImportCsv(text) {
  if (typeof text !== 'string') throw new Error('Upload a CSV or XLSX file to import.');
  if (Buffer.byteLength(text, 'utf8') > 1_000_000) {
    throw Object.assign(new Error('Import data exceeds 1 MB. Split the file and try again.'), { statusCode: 413 });
  }
  const source = text.replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  let closed = false;

  for (let i = 0; i <= source.length; i += 1) {
    const char = source[i];
    if (quoted) {
      if (char === undefined) throw new Error('A quoted field is missing its closing quote.');
      if (char !== '"') field += char;
      else if (source[i + 1] === '"') { field += '"'; i += 1; }
      else { quoted = false; closed = true; }
    } else if (char === ',' || char === '\n' || char === '\r' || char === undefined) {
      row.push(field.trim());
      field = '';
      closed = false;
      if (char !== ',') {
        rows.push(row);
        row = [];
        if (char === '\r' && source[i + 1] === '\n') i += 1;
      }
    } else if (char === '"' && !field && !closed) {
      quoted = true;
    } else {
      if (closed || char === '"') throw new Error('Unexpected quote or text after a quoted field.');
      field += char;
    }
  }
  return rows;
}
