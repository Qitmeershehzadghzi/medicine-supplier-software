import SalesBill from '../models/SalesBill.js';
import Medicine from '../models/Medicine.js';
import { PAYMENT_MODES, TRANSACTION_TYPES } from '../config/constants.js';
import { withSession, withTransaction } from '../utils/withTransaction.js';
import { nonNegative, percentage, validateItems, wholeQuantity } from '../utils/billingValidation.js';
import { allocateBatchesFEFO } from './fefoEngine.js';
import { deductSalesStock, invalidateSalesStock } from './stockService.js';
import { assertInvoiceCanChange, assertInvoiceLedger, restoreInvoiceStock } from './invoiceCancellation.js';
import { postCustomerTransaction } from './ledgerService.js';
import { recordAudit } from './auditService.js';

const money = amount => Math.round(amount * 100) / 100;
const fail = (message, statusCode = 400) => { throw Object.assign(new Error(message), { statusCode }); };
const boxesOn = item => item.quantityBoxes + (item.bonusBoxes || 0);

function revisionRows(lines, original) {
  const used = new Set();
  return lines.map(line => {
    const previous = line.lineId ? original.get(line.lineId) : null;
    if (line.lineId && (!previous || used.has(line.lineId))) fail('An invoice line is missing or duplicated. Reopen the invoice and try again.');
    if (previous) used.add(line.lineId);
    if (!previous && (typeof line.medicineId !== 'string' || !/^[a-f0-9]{24}$/i.test(line.medicineId))) fail('Choose a medicine for each new line.');
    const quantityBoxes = wholeQuantity(line.boxes, 'Boxes');
    const bonusBoxes = wholeQuantity(line.bonusBoxes, 'Bonus boxes');
    if ((!previous && quantityBoxes === 0) || !Number.isSafeInteger(quantityBoxes + bonusBoxes) || quantityBoxes + bonusBoxes === 0) {
      fail(previous ? 'Enter at least one box or remove the line.' : 'Enter at least one paid box for each new medicine.');
    }
    if (line.tpPriceBox == null || line.tpPriceBox === '') fail('Enter a selling rate for every line.');
    return {
      previous, medicineId: line.medicineId, quantityBoxes, bonusBoxes,
      tpPriceBox: nonNegative(line.tpPriceBox, 'Sale price'), discountPercent: percentage(line.discountPercent)
    };
  });
}

function calculateLine(item) {
  const gross = item.quantityBoxes * item.tpPriceBox;
  return { ...item, lineTotal: money(gross - gross * item.discountPercent / 100) };
}

async function allocateNewLine(row, session) {
  const medicine = await withSession(Medicine.findOne({ _id: row.medicineId, isActive: true }), session);
  if (!medicine) fail('This medicine is unavailable for new stock allocation.');
  const allocations = await allocateBatchesFEFO(medicine._id, boxesOn(row), null, session);
  let paidRemaining = row.quantityBoxes;
  const items = [];
  for (const allocation of allocations) {
    const quantityBoxes = Math.min(paidRemaining, allocation.allocatedBoxes);
    await deductSalesStock(allocation.batchStockId, allocation.allocatedBoxes, session);
    items.push(calculateLine({
      medicine: medicine._id, medicineName: medicine.brandName, medicineStrength: medicine.strength,
      batchStock: allocation.batchStockId, batchNumber: allocation.batchNumber, expiryDate: allocation.expiryDate,
      unitCostBox: allocation.costPriceBox ?? medicine.pricing.costPerBox,
      mrpPriceBox: allocation.mrpPriceBox || medicine.pricing.mrpPerBox,
      tpPriceBox: row.tpPriceBox, discountPercent: row.discountPercent,
      quantityBoxes, bonusBoxes: allocation.allocatedBoxes - quantityBoxes
    }));
    paidRemaining -= quantityBoxes;
  }
  return items;
}

export async function reviseInvoice(id, { items: lines, reason, revision, notes, cashChange } = {}, actor) {
  if (!Number.isSafeInteger(revision) || revision < 0) fail('Reopen the invoice before editing.');
  if (typeof reason !== 'string' || !reason.trim() || reason.length > 500) fail('Enter a correction reason of up to 500 characters.');
  if (typeof notes !== 'string' || notes.length > 2000) fail('Keep the invoice notes within 2,000 characters.');
  validateItems(lines);

  const saved = await withTransaction(async session => {
    const bill = await withSession(SalesBill.findById(id), session);
    await assertInvoiceCanChange(bill, session);
    if (bill.revision !== revision) fail('This invoice was already changed. Close the editor and reopen the latest invoice.', 409);
    await assertInvoiceLedger(bill, session);
    const before = bill.toObject();
    const original = new Map(before.items.map(item => [String(item._id), item]));
    const rows = revisionRows(lines, original);
    const retained = new Map(rows.filter(row => row.previous).map(row => [String(row.previous._id), boxesOn(row)]));

    for (const [lineId, item] of original) {
      const released = boxesOn(item) - (retained.get(lineId) || 0);
      if (released > 0) await restoreInvoiceStock(item.batchStock, { ...item, quantity: released }, session);
    }

    const items = [];
    for (const row of rows) {
      const { previous, quantityBoxes, bonusBoxes, tpPriceBox, discountPercent } = row;
      if (!previous) {
        items.push(...await allocateNewLine(row, session));
        continue;
      }
      const extra = boxesOn(row) - boxesOn(previous);
      let unitCostBox = previous.unitCostBox;
      if (extra > 0) {
        const active = await withSession(Medicine.exists({ _id: previous.medicine, isActive: true }), session);
        if (!active) fail('An archived medicine cannot take additional stock.');
        const [batch] = await allocateBatchesFEFO(previous.medicine, extra, previous.batchStock, session);
        if (batch.batchNumber !== previous.batchNumber) fail('An original batch has changed. Reconcile stock before editing.', 409);
        await deductSalesStock(previous.batchStock, extra, session);
        unitCostBox = (boxesOn(previous) * unitCostBox + extra * batch.costPriceBox) / boxesOn(row);
      }
      items.push(calculateLine({ ...previous, quantityBoxes, bonusBoxes, tpPriceBox, discountPercent, unitCostBox }));
    }

    const grossAmount = money(items.reduce((sum, item) => sum + item.quantityBoxes * item.tpPriceBox, 0));
    const netAmount = money(items.reduce((sum, item) => sum + item.lineTotal, 0));
    const cash = bill.paymentMode === PAYMENT_MODES.CASH;
    const paidAmount = cash ? netAmount : bill.paidAmount;
    const invoiceNetChange = money(netAmount - bill.netAmount);
    const invoicePaidChange = money(paidAmount - bill.paidAmount);
    if (!Number.isFinite(netAmount) || !Number.isFinite(grossAmount)) fail('The invoice amount is too large.');
    if (paidAmount > netAmount) fail('The corrected total is below the amount already paid. Reconcile that payment before changing the invoice.', 409);
    if (cash && (invoicePaidChange || cashChange != null) && cashChange !== invoicePaidChange) {
      const action = invoicePaidChange < 0 ? 'refund (enter a negative amount)' : 'received';
      fail(`Enter the actual cash ${action}. The corrected invoice requires a cash change of Rs ${invoicePaidChange.toFixed(2)}.`, 409);
    }

    if (invoiceNetChange || invoicePaidChange) {
      await postCustomerTransaction({
        customerId: bill.customer, transactionType: TRANSACTION_TYPES.INVOICE_REVISION, referenceNo: bill.invoiceNumber,
        debit: Math.max(invoiceNetChange, 0) + Math.max(-invoicePaidChange, 0),
        credit: Math.max(-invoiceNetChange, 0) + Math.max(invoicePaidChange, 0),
        paymentMethod: invoicePaidChange ? PAYMENT_MODES.CASH : 'adjustment',
        description: `Invoice corrected: ${reason.trim()}`, recordedBy: actor,
        invoiceRevision: { invoiceNetChange, invoicePaidChange }, session
      });
    }
    bill.set({
      items, grossAmount, netAmount, paidAmount, totalDiscountAmount: money(grossAmount - netAmount),
      creditAmount: money(netAmount - paidAmount), notes, revision: revision + 1,
      totalProfit: money(netAmount - items.reduce((sum, item) => sum + boxesOn(item) * item.unitCostBox, 0))
    });
    await bill.save({ session });
    await recordAudit({ actor, action: 'edited', entity: 'invoice', entityId: bill._id,
      reason: reason.trim(), before, after: bill.toObject() }, session);
    return bill;
  });
  await invalidateSalesStock();
  return saved;
}
