import { addInwardStock } from './stockService.js';
import { recordAudit } from './auditService.js';
import { createHash, randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { getJwtSecret } from '../middleware/authMiddleware.js';
import Company from '../models/Company.js';
import Customer from '../models/Customer.js';
import Medicine from '../models/Medicine.js';
import BatchStock from '../models/BatchStock.js';
import { postCompanyTransaction, postCustomerTransaction } from './ledgerService.js';
import { deleteCache } from './cacheService.js';
import { withSession, withTransaction } from '../utils/withTransaction.js';
import { parseImportExpiry } from '../utils/importExpiry.js';
import { importTemplates, parseImportCsv } from '../utils/importCsv.js';

const importReceipt = mongoose.model('ImportReceipt', new mongoose.Schema({
  _id: String,
  actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  kind: String,
  count: Number
}, { timestamps: true }));

const digest = source => createHash('sha256').update(source).digest('hex');
const fail = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });
const normalize = value => value.toLowerCase();
const validNumber = /^\d+(?:\.\d{1,2})?$/;

function validateRow(kind, input, records) {
  const required = name => {
    if (!input[name]) throw new Error(`${name} is required`);
    return input[name];
  };
  const number = (name, { optional = false, minimum = 0, integer = false } = {}) => {
    if (optional && !input[name]) return 0;
    const value = Number(required(name));
    if (!validNumber.test(input[name]) || value < minimum || value > 1e12 || (integer && !Number.isSafeInteger(value))) {
      throw new Error(`${name} must be ${integer ? 'a whole number' : 'a number with up to two decimals'} of at least ${minimum}`);
    }
    return value;
  };
  if (kind === 'companies') {
    const name = required('name');
    if (records.companies.some(item => normalize(item.name) === normalize(name))) throw new Error('Company already exists');
    return { key: normalize(name), fields: { name, code: input.code || name.slice(0, 4), phone: input.phone, address: input.address }, balance: number('openingPayable', { optional: true }) };
  }
  if (kind === 'stores') {
    const storeName = required('storeName');
    const phone = required('phone');
    const key = JSON.stringify([normalize(storeName), phone]);
    if (records.stores.some(item => JSON.stringify([normalize(item.storeName), item.phone]) === key)) throw new Error('Medical store with this name and phone already exists');
    return { key, fields: { storeName, phone, address: required('address'), routeArea: required('routeArea') }, balance: number('openingBalance', { optional: true }) };
  }

  const companyName = normalize(required('company'));
  const companies = records.companies.filter(item => item.isActive && normalize(item.name) === companyName);
  if (companies.length !== 1) throw new Error('Company must match exactly one active company');
  const company = companies[0]._id;
  const brandName = required(kind === 'medicines' ? 'brandName' : 'medicine');
  const medicines = records.medicines.filter(item => String(item.company) === String(company) && normalize(item.brandName) === normalize(brandName));

  if (kind === 'medicines') {
    if (medicines.length) throw new Error('Medicine already exists for this company');
    return {
      key: JSON.stringify([company, normalize(brandName)]),
      fields: { brandName, company, genericFormula: required('genericFormula'),
        packaging: { boxesPerCarton: number('boxesPerCarton', { minimum: 1, integer: true }) },
        pricing: { costPerBox: number('costPerBox'), tpPerBox: number('tradePrice'), mrpPerBox: number('mrp') } }
    };
  }

  if (medicines.length !== 1 || !medicines[0].isActive) throw new Error('Medicine must match exactly one active medicine at this company');
  const medicine = medicines[0];
  const batchNumber = required('batchNumber').toUpperCase();
  const existing = records.batches.find(item => String(item.medicine) === String(medicine._id) && item.batchNumber === batchNumber);
  const expiryDate = parseImportExpiry(required('expiryDate'));
  if (!expiryDate || expiryDate <= new Date()) {
    throw new Error('expiryDate must be a future date (YYYY-MM-DD, DD-MM-YYYY, MM-YYYY or Excel serial)');
  }
  const quantity = number('quantity', { minimum: 1, integer: true });
  return {
    key: JSON.stringify([medicine._id, batchNumber]),
    existing,
    fields: { medicine: medicine._id, batchNumber, expiryDate, supplierCompany: company,
      totalBoxesInward: quantity, totalBoxesAvailable: quantity, costPriceBox: number('purchaseRate'),
      tpPriceBox: medicine.pricing.tpPerBox, mrpPriceBox: number('mrp'), warehouseRack: medicine.storageLocation }
  };
}

function readRows(kind, source) {
  const headers = importTemplates[kind];
  if (!Object.hasOwn(importTemplates, kind)) throw fail('Unknown import type');
  let csv;
  try { csv = parseImportCsv(source); } catch (error) { throw fail(error.message, error.statusCode); }
  if (headers.join(',') !== csv[0].join(',')) throw fail('Column headers must match the template.');
  const entries = csv.slice(1).map((cells, index) => ({ cells, row: index + 2 })).filter(({ cells }) => cells.some(Boolean));
  if (entries.length > 300) throw fail('The file has more than 300 data rows. Split it into files of 300 rows or fewer.');
  if (!entries.length) throw fail('The file has no data rows.');
  return { headers, entries };
}

export function reviewImportRows(kind, source, records) {
  return reviewParsedRows(kind, readRows(kind, source), records);
}

function reviewParsedRows(kind, { headers, entries }, records) {
  const seen = new Set();
  return entries.map(({ cells, row }) => {
    const input = Object.fromEntries(headers.map((name, i) => [name, cells[i] || '']));
    try {
      if (cells.length !== headers.length || cells.some(cell => cell.length > 500)) throw new Error('Check column count and keep each cell under 500 characters');
      const data = validateRow(kind, input, records);
      if (seen.has(data.key)) throw new Error('Duplicate record in this file');
      seen.add(data.key);
      if (data.existing) {
        const sameExpiry = new Date(data.existing.expiryDate).getTime() === data.fields.expiryDate.getTime();
        const blocked = data.existing.isDamaged ? 'The existing batch is quarantined.'
          : !sameExpiry ? 'The existing batch has a different expiry date.'
          : null;
        return { row, input, data, conflict: { batchId: String(data.existing._id), canAdd: !blocked },
          error: 'Batch is already recorded. ' + (blocked || 'Choose Add to existing to increase its quantity.') };
      }
      return { row, input, data };
    } catch (error) {
      return { row, input, error: error.message };
    }
  });
}

async function review(kind, source, session) {
  const parsed = readRows(kind, source);
  const records = {};
  if (kind !== 'stores') records.companies = await withSession(Company.find().select('name isActive').lean(), session);
  if (kind === 'stores') records.stores = await withSession(Customer.find().select('storeName phone').lean(), session);
  if (kind === 'stock' || kind === 'medicines') records.medicines = await withSession(Medicine.find().select('brandName company isActive pricing storageLocation').lean(), session);
  if (kind === 'stock') records.batches = await withSession(BatchStock.find().lean(), session);
  return reviewParsedRows(kind, parsed, records);
}

export async function previewImport(kind, source, actor) {
  const reviewed = await review(kind, source);
  const rows = reviewed.map(({ row, input, error, conflict }) => ({ row, input, error, conflict }));
  const fingerprint = digest(source);
  const alreadyImported = Boolean(await importReceipt.exists({ _id: kind + ':' + fingerprint }));
  const conflicts = Object.fromEntries(reviewed.filter(row => row.conflict?.canAdd)
    .map(row => [row.row, row.conflict.batchId]));
  const token = !alreadyImported && reviewed.every(row => !row.error || row.conflict?.canAdd)
    ? jwt.sign({ scope: 'import', kind, digest: fingerprint, actor: String(actor), nonce: randomUUID(), conflicts },
      getJwtSecret(), { expiresIn: '15m' })
    : null;
  return { rows, token, alreadyImported };
}

export async function confirmImport(kind, source, token, actor, addToExisting = []) {
  let proof;
  try { proof = jwt.verify(token, getJwtSecret()); } catch { throw fail('Preview the file again before confirming.'); }
  if (typeof source === 'string' && Buffer.byteLength(source, 'utf8') > 1_000_000) {
    throw fail('Import data exceeds 1 MB. Split the file and try again.', 413);
  }
  if (typeof source !== 'string' || proof.scope !== 'import' || proof.kind !== kind ||
    proof.actor !== String(actor) || proof.digest !== digest(source)) throw fail('The file differs from the preview.');
  const conflicts = proof.conflicts || {};
  const approved = Array.isArray(addToExisting) && new Set(addToExisting);
  if (!approved || approved.size !== Object.keys(conflicts).length ||
    addToExisting.some(row => !Number.isSafeInteger(row) || !Object.hasOwn(conflicts, row))) {
    throw fail('Choose Add to existing for each stock conflict before confirming.', 409);
  }
  const model = { stock: BatchStock, stores: Customer, companies: Company, medicines: Medicine }[kind];

  const receiptId = kind + ':' + proof.digest;
  const applyImport = () => withTransaction(async session => {
    const existing = await withSession(importReceipt.findById(receiptId), session);
    if (existing) return { count: existing.count };
    const rows = await review(kind, source, session);
    if (rows.some(({ row, error, conflict }) => {
      if (approved.has(row)) return !conflict?.canAdd || conflict.batchId !== conflicts[row];
      return Boolean(error);
    })) throw fail('Records changed after preview. Preview the file again to review the errors.', 409);
    await importReceipt.create([{ _id: receiptId, actor, kind, count: rows.length }], { session });

    for (const { row, data } of rows) {
      let record;
      if (data.existing) {
        const fields = data.fields;
        record = await addInwardStock({
          medicineId: fields.medicine, batchNumber: fields.batchNumber, expiryDate: fields.expiryDate,
          costPriceBox: fields.costPriceBox, tpPriceBox: fields.tpPriceBox, mrpPriceBox: fields.mrpPriceBox,
          totalBoxes: fields.totalBoxesAvailable
        }, session);
      } else {
        [record] = await model.create([data.fields], { session });
      }
      let after = record.toObject();
      if (data.balance) {
        const common = { transactionType: 'adjustment', referenceNo: `OPEN-${proof.nonce}-${row}`,
          description: 'Opening balance import', recordedBy: actor, session };
        if (kind === 'stores') {
          const { customer } = await postCustomerTransaction({ ...common, customerId: record._id, debit: data.balance });
          after = customer.toObject();
        } else {
          const { company } = await postCompanyTransaction({ ...common, companyId: record._id, credit: data.balance });
          after = company.toObject();
        }
      }
      await recordAudit({ actor, action: 'imported', entity: kind, entityId: record._id,
        reason: 'Import ' + proof.nonce + ', row ' + row, before: data.existing || null, after }, session);
    }
    await recordAudit({ actor, action: 'imported', entity: kind + ' file', entityId: receiptId, after: { count: rows.length } }, session);
    return { count: rows.length };
  });
  let result;
  try {
    result = await applyImport();
  } catch (error) {
    // A concurrent confirmation can win the unique receipt key.
    if (error.code !== 11000) throw error;
    const existing = await importReceipt.findById(receiptId);
    if (!existing) throw error;
    result = { count: existing.count };
  }
  for (const key of ['companies:*', 'customers:*', 'medicines:*', 'batches:*']) await deleteCache(key);
  return result;
}
