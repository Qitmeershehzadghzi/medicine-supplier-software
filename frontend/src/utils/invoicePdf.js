import { invoiceDetails, invoiceFilename } from './invoiceDetails.js';
import { packPdf } from './imagePdf.js';

const pageWidth = 595;
const pageHeight = 842;
const margin = 36;
const contentWidth = pageWidth - margin * 2;
const right = pageWidth - margin;
const contentBottom = 770;
const totalsHeight = 144;
const teal = '#123b32';
const accent = '#278770';
const ink = '#172c27';
const muted = '#4c625a';
const pale = '#edf6f2';
const line = '#d9e6df';
const danger = '#9b2426';

function text(ctx, value, x, y, { size = 10, weight = 400, color = ink, align = 'left', maxWidth } = {}) {
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  ctx.fillStyle = color;
  ctx.font = weight + ' ' + size + 'px Arial, sans-serif';
  if (maxWidth) ctx.fillText(String(value ?? ''), x, y, maxWidth);
  else ctx.fillText(String(value ?? ''), x, y);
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
  ['Medicine', 46, 'left'], ['Batch / expiry', 210, 'left'],
  ['Boxes', 350, 'right'], ['Rate / box', 428, 'right'], ['Disc.', 474, 'right'], ['Amount', 549, 'right']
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
    box(ctx, 0, 0, pageWidth, 5, teal);
    box(ctx, 0, 0, 105, 5, accent);
    if (!first) {
      text(ctx, profile.name, margin, 28, { size: 12, weight: 700, color: teal, maxWidth: 290 });
      text(ctx, data.reference, right, 28, { size: 10, align: 'right', maxWidth: 210 });
      box(ctx, margin, 49, contentWidth, 1, line);
      y = 65;
      return;
    }
    if (logo) {
      box(ctx, margin, 34, 48, 48, pale);
      drawLogo(ctx, logo, margin + 4, 38);
    }
    const brandX = logo ? margin + 60 : margin;
    const brandWidth = 360 - brandX;
    let brandBottom = block(ctx, wrap(ctx, profile.name, brandWidth, 19, 700), brandX, 34,
      { size: 19, weight: 700, color: teal }) + 4;
    const companyDetails = [profile.address, profile.phone, profile.license && 'Drug license ' + profile.license].filter(Boolean);
    for (const value of companyDetails) {
      brandBottom = block(ctx, wrap(ctx, value, brandWidth), brandX, brandBottom, { color: muted });
    }
    text(ctx, data.cancelled ? 'CANCELLED INVOICE' : 'SALES INVOICE', right, 34,
      { size: 9, weight: 700, color: data.cancelled ? danger : accent, align: 'right' });
    text(ctx, data.reference, right, 51, { size: 18, weight: 700, align: 'right', maxWidth: 182 });
    text(ctx, data.date, right, 77, { color: muted, align: 'right' });
    if (data.revision) text(ctx, data.revision, right, 94, { color: muted, align: 'right' });

    const top = Math.max(brandBottom + 18, data.revision ? 124 : 110);
    const customerLines = wrap(ctx, data.customer.storeName || 'Medical store', 325, 13, 700);
    const contacts = [data.customer.address, data.customer.phone].filter(Boolean).flatMap(value => wrap(ctx, value, 325));
    const height = Math.max(64, 42 + customerLines.length * 17 + contacts.length * 14);
    box(ctx, margin, top, contentWidth, height, pale);
    box(ctx, margin, top, 3, height, accent);
    text(ctx, 'BILL TO', margin + 15, top + 13, { size: 9, weight: 700, color: muted });
    const contactY = block(ctx, customerLines, margin + 15, top + 29, { size: 13, weight: 700 });
    block(ctx, contacts, margin + 15, contactY, { color: muted });
    const paymentX = 414;
    box(ctx, paymentX - 13, top + 13, 1, height - 26, line);
    text(ctx, 'PAYMENT METHOD', paymentX, top + 13, { size: 9, weight: 700, color: muted });
    text(ctx, data.payment, paymentX, top + 30, { size: 12, weight: 700 });
    y = top + height + 21;
  }

  async function finishPage() {
    box(ctx, margin, 791, contentWidth, 1, line);
    text(ctx, [data.reference, data.revision].filter(Boolean).join('  /  '), margin, 802,
      { size: 8.5, color: muted, maxWidth: 370 });
    text(ctx, 'Page ' + (pages.length + 1), pageWidth - margin, 802, { size: 8.5, color: muted, align: 'right' });
    const jpeg = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', .91));
    if (!jpeg || jpeg.type !== 'image/jpeg') throw new Error('Could not render the invoice PDF.');
    pages.push({ width: canvas.width, height: canvas.height, jpeg: new Uint8Array(await jpeg.arrayBuffer()) });
    canvas.width = canvas.height = 0;
  }

  function heading() {
    box(ctx, margin, y, contentWidth, 28, teal);
    columns.forEach(([label, x, align]) => text(ctx, label, x, y + 9, { size: 9, align, color: '#ffffff', weight: 700 }));
    y += 28;
  }

  startPage(true);
  heading();
  for (let index = 0; index < data.rows.length; index++) {
    const row = data.rows[index];
    const names = wrap(ctx, row.name, 153, 10, 700);
    const batches = wrap(ctx, row.batch, 87).concat(row.expiry);
    const height = Math.max(38, names.length * 14 + 16, batches.length * 14 + 15);
    const finalRow = index === data.rows.length - 1;
    const reserve = finalRow && height + totalsHeight <= contentBottom - 93 ? totalsHeight : 0;
    if (y + height + reserve > contentBottom) {
      await finishPage();
      startPage();
      heading();
    }
    if (index % 2 === 1) box(ctx, margin, y, contentWidth, height, '#f6faf8');
    block(ctx, names, 46, y + 9, { weight: 700 });
    block(ctx, batches, 210, y + 9, { color: muted });
    text(ctx, row.boxes, 350, y + 9, { align: 'right', weight: 700, maxWidth: 48 });
    if (row.bonus) text(ctx, '+' + row.bonus + ' free', 350, y + 23, { size: 8.5, align: 'right', color: accent, maxWidth: 48 });
    text(ctx, row.rate, 428, y + 9, { align: 'right', maxWidth: 70 });
    text(ctx, row.discount, 474, y + 9, { align: 'right', maxWidth: 39 });
    text(ctx, row.total, 549, y + 9, { align: 'right', weight: 700, maxWidth: 68 });
    box(ctx, margin, y + height - 1, contentWidth, 1, line);
    y += height;
  }

  if (y + totalsHeight > contentBottom) { await finishPage(); startPage(); }
  y += 18;
  const summaryY = y;
  const totalX = 329;
  box(ctx, totalX, y, right - totalX, 126, pale);
  for (const [index, [label, value]] of data.totals.entries()) {
    const highlight = index === 2;
    const height = highlight ? 30 : 24;
    const color = highlight ? '#ffffff' : teal;
    if (highlight) box(ctx, totalX, y, right - totalX, height, teal);
    text(ctx, label, totalX + 12, y + 7, { size: highlight ? 12 : 10, weight: highlight || index === 4 ? 700 : 400, color });
    text(ctx, value, right - 12, y + 7, { size: highlight ? 12 : 10, weight: 700, align: 'right', color, maxWidth: 109 });
    y += height;
  }
  if (data.notes) {
    let noteY = summaryY + 5;
    text(ctx, 'Notes', margin, noteY, { weight: 700, color: teal });
    noteY += 18;
    for (const note of wrap(ctx, data.notes, totalX - margin - 18)) {
      if (noteY + 14 > contentBottom) {
        await finishPage();
        startPage();
        text(ctx, 'Notes (continued)', margin, y, { weight: 700, color: teal });
        noteY = y + 18;
      }
      text(ctx, note, margin, noteY, { color: muted });
      noteY += 14;
    }
  }
  await finishPage();
  return new File([packPdf(pages)], invoiceFilename(invoice), { type: 'application/pdf' });
}
