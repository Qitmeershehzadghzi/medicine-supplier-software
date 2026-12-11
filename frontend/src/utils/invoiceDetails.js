const currency = new Intl.NumberFormat('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const documentDate = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Karachi', day: '2-digit', month: '2-digit', year: 'numeric'
});
const paymentLabels = { cash: 'Cash', credit: 'Credit', online: 'Bank transfer', bank_transfer: 'Bank transfer', cheque: 'Cheque' };

export const invoiceMoney = value => 'Rs ' + currency.format(Number(value ?? 0));
export function invoiceDate(value) {
  const date = value && new Date(value);
  return date && Number.isFinite(date.getTime()) ? documentDate.format(date).replaceAll('/', '-') : '—';
}

export function invoiceFilename(invoice) {
  const reference = String(invoice.invoiceNumber || 'invoice').replace(/[^a-zA-Z0-9._-]/g, '-').slice(0, 100);
  return reference + (invoice.revision > 0 ? '-rev-' + invoice.revision : '') + '.pdf';
}

export function invoiceDetails(invoice) {
  return {
    reference: invoice.invoiceNumber,
    revision: invoice.revision > 0 ? 'Revision ' + invoice.revision : '',
    date: invoiceDate(invoice.invoiceDate),
    payment: paymentLabels[invoice.paymentMode] || invoice.paymentMode || '—',
    cancelled: Boolean(invoice.cancelledAt),
    customer: invoice.customer || {},
    notes: invoice.notes?.trim(),
    rows: (invoice.items || []).map(item => ({
      name: [item.medicineName || item.medicine?.brandName || item.brandName || 'Medicine',
        item.medicineName ? item.medicineStrength : item.medicine?.strength].filter(Boolean).join(' '),
      batch: item.batchNumber || '—',
      expiry: invoiceDate(item.expiryDate),
      boxes: Number(item.quantityBoxes || 0),
      bonus: Number(item.bonusBoxes || 0),
      rate: invoiceMoney(item.tpPriceBox),
      discount: (item.discountPercent || 0) + '%',
      total: invoiceMoney(item.lineTotal)
    })),
    totals: [
      ['Subtotal', invoiceMoney(invoice.grossAmount)],
      ['Discount', invoiceMoney(invoice.totalDiscountAmount)],
      ['Invoice total', invoiceMoney(invoice.netAmount)],
      [invoice.revision > 0 ? 'Paid' : 'Paid at sale', invoiceMoney(invoice.paidAmount)],
      ['Outstanding', invoiceMoney(invoice.creditAmount)]
    ]
  };
}
