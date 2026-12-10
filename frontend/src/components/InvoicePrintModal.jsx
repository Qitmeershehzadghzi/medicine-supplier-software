import { useState } from 'react';
import { Printer, X } from 'lucide-react';
import { defaultLogo, useBusinessProfile } from '../context/BusinessProfile';

const money = value => 'Rs ' + Number(value ?? 0).toLocaleString('en-PK', {
  minimumFractionDigits: 2, maximumFractionDigits: 2
});
const date = value => (value ? new Date(value).toISOString().slice(0, 10).split('-').reverse().join('-') : '-');

export default function InvoicePrintModal({ invoice, isOpen, onClose, onCancelInvoice }) {
  const [format, setFormat] = useState('a4');
  const [showCancellation, setShowCancellation] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const { profile, status } = useBusinessProfile();
  if (!isOpen || !invoice) return null;

  const thermal = format === 'thermal';
  const customer = invoice.customer || {};
  const rows = invoice.items || [];

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="print-preview-title" className="invoice-overlay fixed inset-0 z-50 overflow-auto bg-black/50 p-4">
      {thermal && <style media="print">{'@page { size: auto; margin: 3mm; }'}</style>}
      <div className="mx-auto max-w-4xl space-y-4">
        <div className="no-print flex flex-wrap items-center gap-3 rounded-xl bg-[var(--bg-surface)] p-4">
          <h2 id="print-preview-title" className="mr-auto font-semibold">Invoice print preview</h2>
          <label className="flex items-center gap-2">Paper
            <select value={format} onChange={event => setFormat(event.target.value)} className="rounded-lg bg-[var(--bg-app)] p-2">
              <option value="a4">A4</option>
              <option value="thermal">80 mm thermal</option>
            </select>
          </label>
          <button type="button" onClick={() => window.print()} disabled={!profile}
            className="flex items-center gap-2 rounded-lg bg-[var(--btn-primary)] px-4 py-2 text-white disabled:opacity-50">
            <Printer className="h-4 w-4" /> Print / save PDF
          </button>
          <button type="button" onClick={onClose} aria-label="Close print preview" className="rounded-lg p-2">
            <X className="h-5 w-5" />
          </button>
          {onCancelInvoice && !invoice.cancelledAt && (
            <button type="button" onClick={() => setShowCancellation(!showCancellation)} className="rounded-lg border border-[var(--danger)]/40 px-3 py-2 text-[var(--danger-text)]">
              Cancel invoice
            </button>
          )}
          {showCancellation && <form className="basis-full space-y-2" onSubmit={async event => {
            event.preventDefault();
            setError(null);
            setCancelling(true);
            try { await onCancelInvoice(reason); } catch (err) {
              const failure = err.response?.data;
              setError({ message: failure?.message || 'Invoice could not be cancelled.',
                nextStep: failure?.nextStep || 'Refresh Sales & Invoices, verify the invoice status, and try again.' });
            } finally { setCancelling(false); }
          }}>
            <label className="grid gap-1">Reason for cancelling
              <textarea required maxLength={500} value={reason} onChange={event => setReason(event.target.value)} className="rounded-lg bg-[var(--bg-app)] p-2" />
            </label>
            <p className="text-sm text-[var(--text-primary)]">This reverses stock and ledger entries. Any money already received must be refunded separately.</p>
            <button disabled={cancelling || !reason.trim()} className="rounded bg-[var(--btn-danger)] px-3 py-2 disabled:opacity-50">Confirm cancellation</button>
            {error && <div role="alert" className="rounded-lg border border-[var(--danger)]/40 bg-[var(--danger-soft)] p-3 text-[var(--danger-text)]"><p className="font-semibold">{error.message}</p><p className="mt-1">{error.nextStep}</p></div>}
          </form>}
          {!profile && (
            <p role="status" className="basis-full text-[var(--warning-text)]">
              {status === 'loading' ? 'Loading business details...' : status === 'error' ?
                'Could not load business details. Reopen the workspace and retry.' :
                'Save your business name, address, phone and license in Business Settings before printing.'}
            </p>
          )}
        </div>
        {profile && (
          <article id="printable-invoice" data-format={format}
            className={thermal ? 'mx-auto w-full max-w-[80mm] bg-white p-3 text-xs text-[var(--text-primary)]' : 'bg-white p-8 text-sm text-[var(--text-primary)]'}>
            <header className={thermal ? 'space-y-1 text-center' : 'flex gap-4'}>
              <img src={profile.logo || defaultLogo} alt="" className={thermal ? 'mx-auto h-9 w-9 object-contain' : 'h-14 w-14 object-contain'} />
              <div>
                <h1 className="text-lg font-bold">{profile.name}</h1>
                <p>{profile.address}</p>
                <p>Phone {profile.phone}</p>
                <p>Drug license {profile.license}</p>
              </div>
            </header>
            <div className="my-3 grid gap-1 border-y border-[var(--border-strong)] py-2">
              <h2 className="font-semibold">Invoice {invoice.invoiceNumber}{invoice.cancelledAt ? ' — CANCELLED' : ''}</h2>
              <p>{date(invoice.invoiceDate)} · {invoice.paymentMode}</p>
              <p className="font-semibold">{customer.storeName}</p>
              <p>{customer.address}</p>
              {customer.phone && <p>{customer.phone}</p>}
            </div>

            <table className="mb-3 w-full table-auto text-left tabular-nums">
              <thead>
                <tr className="border-b border-[var(--border-strong)]">
                  <th scope="col" className="py-1">Medicine</th>
                  {!thermal && <th scope="col">Batch / expiry</th>}
                  <th scope="col" className="text-right">Boxes</th>
                  {!thermal && <th scope="col" className="text-right">Rate</th>}
                  {!thermal && <th scope="col" className="text-right">Discount</th>}
                  <th scope="col" className="text-right">Amount</th>
                </tr>
              </thead>
              <tbody>{rows.map((item, index) => (
                <tr key={item._id || index} className="break-inside-avoid border-b border-[var(--border)] align-top">
                  <td className="py-1 pr-1">
                    {item.medicineName || item.medicine?.brandName || item.brandName || 'Medicine'}
                    {(item.medicineName ? item.medicineStrength : item.medicine?.strength) &&
                      <span className="ml-1">{item.medicineName ? item.medicineStrength : item.medicine.strength}</span>}
                    {thermal && <span className="block">{item.batchNumber} · {date(item.expiryDate)}</span>}
                  </td>
                  {!thermal && <td>{item.batchNumber} / {date(item.expiryDate)}</td>}
                  <td className="text-right">{item.quantityBoxes || 0}{item.bonusBoxes > 0 && <small className="block">+{item.bonusBoxes} free</small>}</td>
                  {!thermal && <td className="text-right">{money(item.tpPriceBox)}</td>}
                  {!thermal && <td className="text-right">{item.discountPercent || 0}%</td>}
                  <td className="text-right">{money(item.lineTotal)}</td>
                </tr>
              ))}</tbody>
            </table>
            <dl className={thermal ? 'space-y-1 tabular-nums' : 'ml-auto w-72 space-y-1 tabular-nums'}>
              {[
                ['Gross', invoice.grossAmount], ['Discount', invoice.totalDiscountAmount],
                ['Net', invoice.netAmount], ['Paid at sale', invoice.paidAmount], ['Outstanding', invoice.creditAmount]
              ].map(([label, value]) => (
                <div key={label} className="flex justify-between gap-2"><dt>{label}</dt><dd className="text-right font-semibold">{money(value)}</dd></div>
              ))}
            </dl>
            {invoice.notes && <p className="mt-3">{invoice.notes}</p>}
          </article>
        )}
      </div>
    </div>
  );
}
