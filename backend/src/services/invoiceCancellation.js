import BatchStock from '../models/BatchStock.js';
import DeliverySheet from '../models/DeliverySheet.js';
import LedgerEntry from '../models/LedgerEntry.js';
import ReturnClaim from '../models/ReturnClaim.js';
import SalesBill from '../models/SalesBill.js';
import { lockCustomerSales, postCustomerTransaction } from './ledgerService.js';
import { recordAudit } from './auditService.js';
import { deleteCache } from './cacheService.js';
import { withSession, withTransaction } from '../utils/withTransaction.js';

const reject = (message, nextStep, statusCode = 409) => Object.assign(new Error(message), { statusCode, nextStep });

export function cancellationReason(value) {
  const reason = typeof value === 'string' ? value.trim() : '';
  if (!reason || reason.length > 500) throw reject("Enter a cancellation reason of up to 500 characters.", "Enter the reason below and submit again.", 400);
  return reason;
}

export function cancellationStock(items) {
  const quantities = new Map();
  if (!items.length) throw reject("The invoice has no allocated stock to reverse.", "Compare the original invoice with the stock register and reconcile it before reversing stock.");
  for (const item of items) {
    const quantity = item.quantityBoxes + (item.bonusBoxes || 0);
    if (!item.batchStock || !Number.isSafeInteger(quantity) || quantity <= 0) {
      throw reject("This historical invoice has incomplete batch allocations.", "Use the original invoice and stock register to reconcile the missing allocations with the owner.");
    }
    const id = String(item.batchStock);
    const batch = quantities.get(id) || { medicine: item.medicine, batchNumber: item.batchNumber, quantity: 0 };
    if (String(batch.medicine) !== String(item.medicine) || batch.batchNumber !== item.batchNumber) {
      throw reject("This invoice has inconsistent batch allocations.", "Check the medicine and batch references on the original invoice. Reconcile the stock before attempting a reversal.");
    }
    batch.quantity += quantity;
    quantities.set(id, batch);
  }
  return quantities;
}

export async function assertInvoiceCanChange(bill, session) {
  if (!bill) throw reject("Invoice not found.", "Refresh Sales & Invoices and reopen the invoice from the list.", 404);
  if (bill.cancelledAt) throw reject("Invoice is already cancelled.", "Refresh the invoice list and check the existing reversal in Audit Log.");
  if (bill.deliveryStatus !== 'pending' || await withSession(DeliverySheet.exists({ 'invoices.salesBill': bill._id }), session)) {
    throw reject("The invoice is on a dispatch or has already left the warehouse.", "Open Delivery & Collections and confirm the shipment status. Use Returns & Claims if the goods were delivered.");
  }
  const initialCredit = Math.round((bill.netAmount - bill.paidAmount) * 100) / 100;
  if (initialCredit !== bill.creditAmount) throw reject("The invoice has later collections that require reconciliation.", "Open Party Statements and reconcile the later payment with the owner before changing this invoice.");
  const stock = cancellationStock(bill.items);
  await lockCustomerSales(bill.customer, session);
  const matchedReturn = await withSession(ReturnClaim.exists({
    customer: bill.customer, returnType: 'sales_return', status: { $nin: ['draft', 'rejected'] },
    claimDate: { $gte: bill.invoiceDate },
    $or: Array.from(stock.values(), batch => ({
      items: { $elemMatch: { medicine: batch.medicine, batchNumber: batch.batchNumber } }
    }))
  }), session);
  if (matchedReturn) throw reject("A matching return exists. Reconcile the return before changing the invoice.", "Open Returns & Claims and review the matching return and credit note with the owner.");
  return stock;
}

export async function restoreInvoiceStock(batchId, batch, session) {
  const result = await BatchStock.updateOne({
    _id: batchId, medicine: batch.medicine, batchNumber: batch.batchNumber
  }, { $inc: { totalBoxesAvailable: batch.quantity } }, { session });
  if (result.matchedCount !== 1) throw reject("An original batch could not be matched.", "Find the original medicine and batch in Stock & Reorder. Reconcile the missing or changed batch with the owner.");
}

export async function assertInvoiceLedger(bill, session) {
  const entries = await withSession(LedgerEntry.find({
    customer: bill.customer, transactionType: { $in: ['sale', 'invoice_revision'] }, referenceNo: bill.invoiceNumber
  }).select('transactionType debit credit invoiceNetChange invoicePaidChange').lean(), session);
  const sales = entries.filter(entry => entry.transactionType === 'sale');
  let net = sales[0]?.debit ?? 0;
  let paid = sales[0]?.credit ?? 0;
  for (const entry of entries) {
    if (entry.transactionType !== 'invoice_revision') continue;
    net += entry.invoiceNetChange;
    paid += entry.invoicePaidChange;
  }
  if (sales.length > 1 || Math.round(net * 100) !== Math.round(bill.netAmount * 100) ||
      Math.round(paid * 100) !== Math.round(bill.paidAmount * 100)) {
    throw reject("The original invoice ledger entry could not be reconciled.", "Open the store party statement and compare the sale entry with the original invoice before retrying.");
  }
}

export async function cancelInvoice(id, text, actor) {
  const reason = cancellationReason(text);
  const invoice = await withTransaction(async session => {
    const bill = await withSession(SalesBill.findById(id), session);
    const stock = await assertInvoiceCanChange(bill, session);
    await assertInvoiceLedger(bill, session);
    const before = bill.toObject();
    for (const [batchId, batch] of stock) await restoreInvoiceStock(batchId, batch, session);
    if (bill.netAmount > 0) {
      await postCustomerTransaction({
        customerId: bill.customer, transactionType: 'adjustment', referenceNo: `VOID-${bill.invoiceNumber}`,
        credit: bill.netAmount, debit: bill.paidAmount,
        description: `Invoice cancelled: ${reason}`, recordedBy: actor, session
      });
    }

    bill.cancelledAt = new Date();
    bill.cancellationReason = reason;
    bill.cancelledBy = actor;
    bill.deliveryStatus = 'cancelled';
    bill.creditAmount = 0;
    await bill.save({ session });
    await recordAudit({ actor, action: 'cancelled', entity: 'invoice', entityId: bill._id, reason, before, after: bill.toObject() }, session);
    return bill;
  });
  for (const key of ['medicines:*', 'customers:*', 'batches:*']) await deleteCache(key);
  return invoice;
}
