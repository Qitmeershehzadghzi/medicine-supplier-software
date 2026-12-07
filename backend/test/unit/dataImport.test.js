import assert from 'node:assert/strict';
import test from 'node:test';
import { parseImportCsv } from '../../src/utils/importCsv.js';
import { reviewImportRows } from '../../src/services/importService.js';

test('CSV supports Excel BOM, quoted commas, embedded line breaks and doubled quotes', () => {
  assert.deepEqual(parseImportCsv('\uFEFFa,b\r\n"one,two","line\n""quoted"""'), [
    ['a', 'b'], ['one,two', 'line\n"quoted"']
  ]);
  assert.throws(() => parseImportCsv('a,b\n"unterminated'), /closing quote/);
});

test('preview reports invalid balances and duplicates without writing records', () => {
  const rows = reviewImportRows('stores', [
    'storeName,phone,address,routeArea,openingBalance',
    'Green Pharmacy,03001234567,Main Road,East,150.50',
    'Green Pharmacy,03001234567,Main Road,East,12',
    'Blue Pharmacy,03001234568,Main Road,East,-9'
  ].join('\n'), { stores: [] });
  assert.equal(rows[0].data.balance, 150.50);
  assert.equal(rows[0].data.fields.phone, '03001234567');
  assert.match(rows[1].error, /Duplicate/);
  assert.match(rows[2].error, /openingBalance/);
  assert.deepEqual(rows.map(row => row.row), [2, 3, 4]);
});

test('company and medicine import require unique master records and a valid company', () => {
  assert.match(reviewImportRows('companies', 'name,code,phone,address,openingPayable\nNorth,,,,20',
    { companies: [{ name: 'north' }] })[0].error, /already exists/);
  const medicineCsv = 'brandName,genericFormula,company,boxesPerCarton,costPerBox,tradePrice,mrp\nBrand,Formula,North,20,10,15,18';
  assert.match(reviewImportRows('medicines', medicineCsv, { companies: [], medicines: [] })[0].error, /active company/);
  assert.equal(reviewImportRows('medicines', medicineCsv,
    { companies: [{ _id: 'company', name: 'North', isActive: true }], medicines: [] })[0].data.fields.pricing.mrpPerBox, 18);
});

test('opening stock validates batch, expiry and whole quantities', () => {
  const records = {
    companies: [{ _id: 'company', name: 'North', isActive: true }],
    medicines: [{ _id: 'med', company: 'company', brandName: 'Brand', isActive: true, pricing: { tpPerBox: 25 } }],
    batches: [{ medicine: 'med', batchNumber: 'TAKEN' }]
  };
  const rows = reviewImportRows('stock', [
    'company,medicine,batchNumber,expiryDate,quantity,purchaseRate,mrp',
    'North,Brand,new,2099-12-01,20,10,30',
    'North,Brand,taken,2099-12-01,20,10,30',
    'North,Brand,bad-date,2099-02-30,20,10,30',
    'North,Brand,fraction,2099-12-01,0.5,10,30'
  ].join('\n'), records);
  assert.equal(rows[0].data.fields.totalBoxesAvailable, 20);
  assert.equal(rows[0].data.fields.batchNumber, 'NEW');
  assert.match(rows[1].error, /already recorded/);
  assert.match(rows[2].error, /future date/);
  assert.match(rows[3].error, /whole number/);
});

test('expiry accepts day-first, month-year and Excel date serials', async () => {
  const { parseImportExpiry } = await import('../../src/utils/importExpiry.js');
  const output = value => parseImportExpiry(value)?.toISOString().slice(0, 10) || null;
  assert.equal(output('31-12-2099'), '2099-12-31');
  assert.equal(output('02-2096'), '2096-02-29');
  assert.equal(output('02-2099'), '2099-02-28');
  assert.equal(output('46023.5'), '2026-01-01');
  assert.equal(output('60'), null);
  assert.equal(output('31-02-2099'), null);
  assert.equal(output('13-2099'), null);
});

test('existing batch conflict is flagged for differently formatted stock rows', () => {
  const header = 'company,medicine,batchNumber,expiryDate,quantity,purchaseRate,mrp';
  const records = {
    companies: [{ _id: 'company', name: 'North', isActive: true }],
    medicines: [{ _id: 'med', company: 'company', brandName: 'Brand', isActive: true, pricing: { tpPerBox: 25 } }],
    batches: []
  };
  const [initial] = reviewImportRows('stock', header + '\nNorth,Brand,B1,2099-12-01,20,10,30', records);
  assert.equal(initial.error, undefined);
  records.batches.push({ ...initial.data.fields, _id: 'batch' });
  const [repeat] = reviewImportRows('stock', '\uFEFF' + header + '\r\n"North","Brand","b1","01-12-2099","20","10.00","30"\r\n', records);
  assert.match(repeat.error, /already recorded/);
  assert.deepEqual(repeat.conflict, { batchId: 'batch', canAdd: true });
  records.batches[0].isDamaged = true;
  assert.equal(reviewImportRows('stock', header + '\nNorth,Brand,B1,2099-12-01,20,10,30', records)[0].conflict.canAdd, false);
});

test('imports reject payloads over 1 MB in UTF-8 and files over 300 data rows', () => {
  assert.throws(() => parseImportCsv('é'.repeat(500001)), /exceeds 1 MB/);
  const source = 'name,code,phone,address,openingPayable\n' + 'North,,,,0\n'.repeat(301);
  assert.throws(() => reviewImportRows('companies', source, { companies: [] }), /more than 300 data rows/);
});
