import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Download, Pencil, Printer, Send, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { defaultLogo, useBusinessProfile } from '../context/BusinessProfile';
import { invoiceDetails } from '../utils/invoiceDetails.js';
import { workspacePaths } from '../workspaceRoutes.js';
import { Button } from './ui';

function downloadPdf(file) {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function InvoicePaper({ data, profile, format }) {
  const thermal = format === 'thermal';
  return <article id="printable-invoice" className="invoice-paper" data-format={format}>
    <header className="invoice-paper-header">
      <div className="invoice-company">
        <img src={profile.logo || defaultLogo} alt="" />
        <div>
          <h2>{profile.name}</h2>
          {profile.address && <p>{profile.address}</p>}
          {profile.phone && <p>{profile.phone}</p>}
          {profile.license && <p>Drug license {profile.license}</p>}
        </div>
      </div>
      <div className="invoice-paper-reference" data-cancelled={data.cancelled || undefined}>
        <span className="invoice-paper-label">{data.cancelled ? 'Cancelled invoice' : 'Sales invoice'}</span>
        <strong>{data.reference}</strong>
        <div className="invoice-paper-meta">
          <span>{data.date}</span>
          {data.revision && <span>{data.revision}</span>}
        </div>
      </div>
    </header>
    <div className="invoice-bill-to">
      <div><span>Bill to</span><strong>{data.customer.storeName || 'Medical store'}</strong>
        {data.customer.address && <p>{data.customer.address}</p>}
        {data.customer.phone && <p>{data.customer.phone}</p>}</div>
      <div className="invoice-payment"><span>Payment method</span><strong>{data.payment}</strong></div>
    </div>
    <div className="invoice-paper-table">
      <table>
        <thead><tr>
          <th scope="col">Medicine</th>
          {!thermal && <th scope="col">Batch / expiry</th>}
          <th scope="col">Boxes</th>
          {!thermal && <th scope="col">Rate / box</th>}
          {!thermal && <th scope="col">Discount</th>}
          <th scope="col">Amount</th>
        </tr></thead>
        <tbody>{data.rows.map((item, index) => (
          <tr key={index}>
            <td><strong>{item.name}</strong>{thermal && <small>{item.batch} · {item.expiry}</small>}</td>
            {!thermal && <td>{item.batch}<small>{item.expiry}</small></td>}
            <td>{item.boxes}{item.bonus > 0 && <small className="invoice-bonus">+{item.bonus} free</small>}</td>
            {!thermal && <td>{item.rate}</td>}
            {!thermal && <td>{item.discount}</td>}
            <td className="font-bold">{item.total}</td>
          </tr>
        ))}</tbody>
      </table>
    </div>
    <div className="invoice-paper-summary">
      <dl className="invoice-totals">
        {data.totals.map(([label, value]) => <div key={label} data-total={label === 'Invoice total' || undefined}>
          <dt>{label}</dt><dd>{value}</dd>
        </div>)}
      </dl>
      {data.notes && <div className="invoice-notes"><strong>Notes</strong><p>{data.notes}</p></div>}
    </div>
  </article>;
}

export default function InvoicePrintModal({ invoice, isOpen, onClose, onCancelInvoice, onEditInvoice, justSaved = false }) {
  const [format, setFormat] = useState('a4');
  const [showCancellation, setShowCancellation] = useState(false);
  const [reason, setReason] = useState('');
  const [cancelError, setCancelError] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [file, setFile] = useState(null);
  const [pdfError, setPdfError] = useState('');
  const [shareMessage, setShareMessage] = useState('');
  const [sharing, setSharing] = useState(false);
  const dialogRef = useRef(null);
  const closeRef = useRef(null);
  const { profile, status } = useBusinessProfile();
  const { user } = useAuth();

  useEffect(() => {
    if (!isOpen || !invoice || !profile || file) return;
    let current = true;
    import('../utils/invoicePdf.js').then(({ createInvoicePdf }) => createInvoicePdf(invoice, profile))
      .then(pdf => { if (current) setFile(pdf); })
      .catch(() => { if (current) setPdfError('Could not create the PDF. You can still use Print and select Save as PDF in the print window.'); });
    return () => { current = false; };
  }, [isOpen, invoice, profile, file]);

  useEffect(() => {
    if (!isOpen) return;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
    };
  }, [isOpen]);

  if (!isOpen || !invoice) return null;
  const data = invoiceDetails(invoice);

  async function share() {
    if (!file || sharing) return;
    setShareMessage('');
    let canShare = false;
    try { canShare = Boolean(navigator.share && navigator.canShare?.({ files: [file] })); } catch { /* use download */ }
    if (canShare) {
      setSharing(true);
      try {
        await navigator.share({ title: 'Invoice ' + data.reference, files: [file] });
        return;
      } catch (error) {
        if (error.name === 'AbortError') return;
      } finally { setSharing(false); }
    }
    downloadPdf(file);
    setShareMessage('PDF downloaded. Attach it in WhatsApp, email or another messaging app.');
  }

  function keepFocus(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      if (!cancelling) onClose();
    }
    if (event.key !== 'Tab') return;
    const controls = [...dialogRef.current.querySelectorAll('button:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href]')];
    if (event.shiftKey && document.activeElement === controls[0] && controls.length) {
      event.preventDefault();
      controls.at(-1).focus();
    } else if (!event.shiftKey && document.activeElement === controls.at(-1) && controls.length) {
      event.preventDefault();
      controls[0].focus();
    }
  }

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="print-preview-title" className="invoice-overlay"
      ref={dialogRef} onKeyDown={keepFocus}>
      {format === 'thermal' && <style media="print">{'@page { size: auto; margin: 3mm; }'}</style>}
      <div className="invoice-overlay-content">
        <div className="no-print invoice-toolbar">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 id="print-preview-title" className="flex items-center gap-2 text-lg font-extrabold">
                {justSaved && <CheckCircle2 size={21} className="text-[var(--success-text)]" aria-hidden="true" />}
                {justSaved ? 'Invoice saved' : 'Invoice preview'}
              </h2>
              <p className="text-sm text-[var(--text-secondary)]">{data.reference} · {data.customer.storeName}</p>
            </div>
            <button ref={closeRef} type="button" disabled={cancelling} onClick={onClose} aria-label="Close invoice preview"
              className="grid h-11 w-11 shrink-0 place-items-center rounded-xl hover:bg-[var(--bg-subtle)]"><X size={21} aria-hidden="true" /></button>
          </div>
          <div className="invoice-toolbar-actions">
            <Button icon={Printer} onClick={() => window.print()} disabled={!profile}>Print</Button>
            <Button variant="secondary" icon={Send} onClick={share} disabled={!file || sharing}>{sharing ? 'Opening share…' : 'Send PDF'}</Button>
            <Button variant="ghost" icon={Download} onClick={() => downloadPdf(file)} disabled={!file}>Download PDF</Button>
            {onEditInvoice && !data.cancelled && <Button variant="secondary" icon={Pencil} onClick={onEditInvoice}>Edit invoice</Button>}
            <label className="invoice-paper-format">
              Print paper
              <select value={format} onChange={event => setFormat(event.target.value)} className="min-h-11 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2">
                <option value="a4">A4</option><option value="thermal">80 mm thermal</option>
              </select>
            </label>
          </div>
          {profile && !file && !pdfError && <p role="status" className="text-sm">Preparing the PDF…</p>}
          {pdfError && <p role="alert" className="text-sm text-[var(--warning-text)]">{pdfError}</p>}
          {shareMessage && <p role="status" className="text-sm">{shareMessage}</p>}
          {!profile && <div className="text-sm text-[var(--warning-text)]" role="status">
            {status === 'loading' ? 'Loading business details…' : status === 'error' ? 'Business details could not be loaded. Reopen this invoice to retry.' :
              user?.workspaceRole === 'owner'
                ? <>Add your business details once in <a className="font-bold underline" href={workspacePaths.settings}>Business Settings</a> to print and share invoices.</>
                : 'Ask the owner to fill in Business Settings so invoices can be printed and shared.'}
          </div>}
          {onCancelInvoice && !data.cancelled && <details onToggle={event => setShowCancellation(event.currentTarget.open)}>
            <summary className="cursor-pointer text-sm font-semibold text-[var(--danger-text)]">Cancel invoice</summary>
            {showCancellation && <form className="mt-3 space-y-2" onSubmit={async event => {
              event.preventDefault();
              setCancelError(null);
              setCancelling(true);
              try { await onCancelInvoice(reason); }
              catch (err) {
                const failure = err.response?.data;
                setCancelError({ message: failure?.message || 'Invoice could not be cancelled.',
                  nextStep: failure?.nextStep || 'Refresh Sales & Invoices, verify the invoice status, and try again.' });
              } finally { setCancelling(false); }
            }}>
              <label className="grid gap-1">Reason for cancelling
                <textarea required maxLength={500} value={reason} onChange={event => setReason(event.target.value)} className="rounded-lg border border-[var(--border)] bg-[var(--bg-app)] p-2" />
              </label>
              <p className="text-sm">Stock and ledger entries will be reversed. Refund any money already received separately.</p>
              <Button variant="danger" type="submit" disabled={cancelling || !reason.trim()}>Confirm cancellation</Button>
              {cancelError && <div role="alert" className="rounded-lg bg-[var(--danger-soft)] p-3 text-[var(--danger-text)]">
                <p className="font-bold">{cancelError.message}</p><p>{cancelError.nextStep}</p>
              </div>}
            </form>}
          </details>}
        </div>
        {profile && <InvoicePaper data={data} profile={profile} format={format} />}
      </div>
    </div>
  );
}
