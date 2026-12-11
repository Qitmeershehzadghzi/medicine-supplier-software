import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { packPdf } from '../src/utils/imagePdf.js';
import { invoiceDetails, invoiceFilename } from '../src/utils/invoiceDetails.js';
import { createInvoicePdf } from '../src/utils/invoicePdf.js';

const invoice = {
  invoiceNumber: 'INV-7291', invoiceDate: '2026-12-10T20:00:00Z', paymentMode: 'credit',
  customer: { storeName: 'Garden Medical', address: 'Main Road', phone: '03001234567' },
  grossAmount: 1400, totalDiscountAmount: 100, netAmount: 1300, paidAmount: 400, creditAmount: 900,
  items: [{ medicineName: 'Recorded brand', medicineStrength: '500 mg', medicine: { brandName: 'Changed brand' },
    batchNumber: 'B-101', expiryDate: '2027-02-01', quantityBoxes: 10, bonusBoxes: 2, tpPriceBox: 140,
    discountPercent: 5, lineTotal: 1300 }]
};
const profile = { name: 'Garden Pharma Distribution', address: 'Karachi', phone: '03007894561', license: 'DR-123' };
const jpeg = await readFile(new URL('../public/pharma-studio.jpg', import.meta.url));

test('invoice presentation uses saved names, totals, and the Pakistan calendar', () => {
  const data = invoiceDetails(invoice);
  assert.equal(data.date, '11-12-2026');
  assert.equal(data.rows[0].name, 'Recorded brand 500 mg');
  assert.equal(data.rows[0].bonus, 2);
  assert.deepEqual(data.totals.at(-1), ['Outstanding', 'Rs 900.00']);
  const corrected = { ...invoice, revision: 2 };
  assert.equal(invoiceDetails(corrected).revision, 'Revision 2');
  assert.equal(invoiceFilename(corrected), 'INV-7291-rev-2.pdf');
});

test('PDF cross-reference offsets reflect binary JPEG lengths on every page', async () => {
  const image = { width: 1200, height: 800, jpeg };
  const blob = packPdf([image, image]);
  const text = Buffer.from(await blob.arrayBuffer()).toString('latin1');
  assert.equal(blob.type, 'application/pdf');
  assert.ok(text.startsWith('%PDF-1.4'));
  assert.match(text, /\/Count 2/);
  const offset = Number(text.match(/startxref\n(\d+)/)[1]);
  assert.equal(text.slice(offset, offset + 4), 'xref');
  const entries = text.slice(offset).split('\n').slice(3, 11);
  entries.forEach((entry, index) => assert.ok(text.startsWith((index + 1) + ' 0 obj', Number(entry.slice(0, 10)))));
});

test('long invoices repeat column headings, include every medicine and finish with the totals', async t => {
  const textDrawn = [];
  let imagesDrawn = 0;
  t.after(() => { delete globalThis.Image; delete globalThis.document; });
  globalThis.Image = class {
    naturalWidth = 40;
    naturalHeight = 40;
    set src(_value) { queueMicrotask(() => this.onload()); }
  };
  globalThis.document = {
    createElement() {
      const ctx = { scale() {}, fillRect() {}, drawImage() { imagesDrawn++; }, fillText(value) { textDrawn.push(value); },
        measureText(value) { return { width: value.length * 5 }; } };
      return { getContext: () => ctx, toBlob: callback => callback(new Blob([jpeg], { type: 'image/jpeg' })) };
    }
  };
  const items = Array.from({ length: 40 }, (_, index) => ({ ...invoice.items[0], medicineName: 'Product-' + index }));
  const file = await createInvoicePdf({ ...invoice, items }, profile);
  assert.equal(file.name, 'INV-7291.pdf');
  assert.equal(file.type, 'application/pdf');
  assert.ok(textDrawn.filter(value => value === 'Medicine').length > 1);
  assert.ok(textDrawn.includes('Product-39 500 mg'));
  assert.ok(textDrawn.includes('Garden Medical'));
  assert.equal(textDrawn.filter(value => value === 'Outstanding').length, 1);
  assert.equal(imagesDrawn, 1);
});
