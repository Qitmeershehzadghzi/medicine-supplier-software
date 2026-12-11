import { invoiceDetails, invoiceFilename } from './invoiceDetails.js';
import { packPdf } from './imagePdf.js';

const pageWidth = 595;
const pageHeight = 842;
const margin = 38;
const contentWidth = pageWidth - margin * 2;
const teal = '#103a30';
const ink = '#192b24';
const muted = '#4a6056';
const pale = '#edf5ef';
const line = '#d5e3d8';

function text(ctx, value, x, y, { size = 10, weight = 400, color = ink, align = 'left' } = {}) {
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  ctx.fillStyle = color;
  ctx.font = weight + ' ' + size + 'px Arial, sans-serif';
  ctx.fillText(String(value ?? ''), x, y);
}

function wrap(ctx, value, width, size = 10, weight = 400) {
  ctx.font = weight + ' ' + size + 'px Arial, sans-serif';
  const result = [];
  for (const paragraph of String(value ?? '').split(/\r?\n/)) {
    let current = '';
    for (const word of paragraph.trim().split(/\s+/)) {
      const next = current ? current + ' ' + word : word;
      if (ctx.measureText(next).width <= width) { current = next; continue; }
      if (current) result.push(current);
      current = '';
      for (const char of word) {
        if (current && ctx.measureText(current + char).width > width) {
          result.push(current);
          current = '';
        }
        current += char;
      }
    }
    result.push(current);
  }
  return result;
}

function block(ctx, lines, x, y, style = {}) {
  const step = (style.size || 10) + 4;
  lines.forEach((lineText, index) => text(ctx, lineText, x, y + step * index, style));
  return y + lines.length * step;
}

function box(ctx, x, y, width, height, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, width, height);
}

function drawLogo(ctx, logo, x, y) {
  if (!logo) return;
  const ratio = 40 / Math.max(logo.naturalWidth, logo.naturalHeight);
  const w = logo.naturalWidth * ratio;
  const h = logo.naturalHeight * ratio;
  ctx.drawImage(logo, x + (40 - w) / 2, y + (40 - h) / 2, w, h);
}

function loadLogo(source) {
  return new Promise(resolve => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = source;
  });
}

const columns = [
  ['Medicine', 47, 'left'], ['Batch / expiry', 228, 'left'],
  ['Boxes', 354, 'right'], ['Rate / box', 425, 'right'], ['Disc.', 468, 'right'], ['Amount', 548, 'right']
];

export async function createInvoicePdf(invoice, profile) {
  const data = invoiceDetails(invoice);
  const source = /^data:image\/(?:png|jpeg|webp);base64,/.test(profile.logo || '') ? profile.logo : '/pharmadistro.svg';
  const logo = await loadLogo(source);
  const pages = [];
  let canvas, ctx, y;

  function startPage(first = false) {
    canvas = document.createElement('canvas');
    canvas.width = pageWidth * 2;
    canvas.height = pageHeight * 2;
    ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('PDF preview is unavailable in this browser.');
    ctx.scale(2, 2);
    box(ctx, 0, 0, pageWidth, pageHeight, '#ffffff');
    box(ctx, 0, 0, pageWidth, 8, teal);
    if (!first) {
      text(ctx, profile.name, margin, 28, { size: 12, weight: 700, color: teal });
      text(ctx, data.reference, pageWidth - margin, 28, { size: 11, align: 'right' });
      y = 58;
      return;
    }
    drawLogo(ctx, logo, margin, 33);
    const brandX = logo ? 89 : margin;
    let left = block(ctx, wrap(ctx, profile.name, 264, 17, 700), brandX, 35, { size: 17, weight: 700, color: teal });
    for (const value of [profile.address, profile.phone, 'Drug license ' + profile.license]) {
      if (value) left = block(ctx, wrap(ctx, value, 264), brandX, left, { color: muted });
    }
    const right = pageWidth - margin;
    text(ctx, data.cancelled ? 'CANCELLED INVOICE' : 'SALES INVOICE', right, 35,
      { size: 12, weight: 700, color: data.cancelled ? '#9f2525' : teal, align: 'right' });
    text(ctx, data.reference, right, 54, { size: 11, weight: 700, align: 'right' });
    text(ctx, data.date, right, 71, { color: muted, align: 'right' });
    if (data.revision) text(ctx, data.revision, right, 86, { color: muted, align: 'right' });

    const top = Math.max(left + 14, 102);
    const customerLines = wrap(ctx, data.customer.storeName || 'Medical store', 310, 13, 700);
    const contacts = [data.customer.address, data.customer.phone].filter(Boolean).flatMap(value => wrap(ctx, value, 310));
    const height = 41 + customerLines.length * 17 + contacts.length * 14;
    box(ctx, margin, top, contentWidth, height, pale);
    text(ctx, 'BILL TO', margin + 12, top + 11, { size: 8.5, weight: 700, color: teal });
    const contactY = block(ctx, customerLines, margin + 12, top + 25, { size: 13, weight: 700 });
    block(ctx, contacts, margin + 12, contactY, { color: muted });
    text(ctx, 'PAYMENT', right - 12, top + 11, { size: 8.5, weight: 700, color: teal, align: 'right' });
    text(ctx, data.payment, right - 12, top + 28, { weight: 700, align: 'right' });
    y = top + height + 16;
  }

  async function finishPage() {
    box(ctx, margin, 791, contentWidth, 1, line);
    text(ctx, data.reference, margin, 802, { size: 8.5, color: muted });
    text(ctx, 'Page ' + (pages.length + 1), pageWidth - margin, 802, { size: 8.5, color: muted, align: 'right' });
    const jpeg = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', .91));
    if (!jpeg || jpeg.type !== 'image/jpeg') throw new Error('Could not render the invoice PDF.');
    pages.push({ width: canvas.width, height: canvas.height, jpeg: new Uint8Array(await jpeg.arrayBuffer()) });
    canvas.width = canvas.height = 0;
  }

  function heading() {
    box(ctx, margin, y, contentWidth, 26, teal);
    columns.forEach(([label, x, align]) => text(ctx, label, x, y + 8, { size: 9, align, color: '#ffffff', weight: 700 }));
    y += 26;
  }

  startPage(true);
  heading();
  for (let index = 0; index < data.rows.length; index++) {
    const row = data.rows[index];
    const names = wrap(ctx, row.name, 169, 10, 700);
    const batches = wrap(ctx, row.batch, 89).concat(row.expiry);
    const height = Math.max(38, names.length * 14 + 16, batches.length * 14 + 15);
    if (y + height > 770) {
      await finishPage();
      startPage();
      heading();
    }
    if (index % 2 === 1) box(ctx, margin, y, contentWidth, height, '#f5f8f5');
    block(ctx, names, 47, y + 8, { weight: 700 });
    block(ctx, batches, 228, y + 8, { color: muted });
    text(ctx, String(row.boxes), 354, y + 8, { align: 'right', weight: 700 });
    if (row.bonus) text(ctx, '+' + row.bonus + ' free', 354, y + 22, { size: 8, align: 'right', color: muted });
    text(ctx, row.rate, 425, y + 8, { align: 'right' });
    text(ctx, row.discount, 468, y + 8, { align: 'right' });
    text(ctx, row.total, 548, y + 8, { align: 'right', weight: 700 });
    box(ctx, margin, y + height - 1, contentWidth, 1, line);
    y += height;
  }

  if (y + 158 > 770) { await finishPage(); startPage(); }
  y += 16;
  const totalX = 314;
  data.totals.forEach(([label, value], index) => {
    const highlight = index === 2;
    if (highlight) box(ctx, totalX, y, pageWidth - margin - totalX, 27, pale);
    text(ctx, label, totalX + 10, y + 7, { size: highlight ? 12 : 10, weight: highlight ? 700 : 400 });
    text(ctx, value, pageWidth - margin - 10, y + 7, { size: highlight ? 12 : 10, weight: 700, align: 'right', color: teal });
    y += highlight ? 29 : 22;
  });
  if (data.notes) {
    y += 12;
    const notes = wrap(ctx, data.notes, contentWidth);
    if (y + 32 > 770) { await finishPage(); startPage(); }
    text(ctx, 'Notes', margin, y, { weight: 700 });
    y += 17;
    for (const note of notes) {
      if (y + 14 > 770) { await finishPage(); startPage(); }
      text(ctx, note, margin, y, { color: muted });
      y += 14;
    }
  }
  await finishPage();
  return new File([packPdf(pages)], invoiceFilename(invoice), { type: 'application/pdf' });
}
