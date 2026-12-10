import InvoicePrintModal from './InvoicePrintModal';
import React, { useEffect, useState } from 'react';
import api from '../api/client';

const money = value => Number(value || 0).toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const date = value => value ? new Date(value).toLocaleDateString('en-PK') : '—';
const field = 'bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-lg p-2 text-sm w-full';
const button = 'px-4 py-2 rounded-lg bg-[var(--btn-primary)] text-white disabled:opacity-40';
const blank = () => ({ medicineId: '', boxes: 1, bonusBoxes: 0, rate: '', discount: 0, cashDiscount: 0, batchNumber: '', expiryDate: '' });
function Table({ headers, rows }) {
  return <div className="overflow-x-auto"><table className="w-full text-sm text-left"><thead><tr>{headers.map(h => <th key={h} className="p-3 text-[var(--text-secondary)] border-b border-[var(--border-strong)]">{h}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className="p-3 border-b border-[var(--border)]">{c}</td>)}</tr>)}</tbody></table>{!rows.length && <p className="p-6 text-[var(--text-secondary)]">No records found.</p>}</div>;
}
export default function Operations({ mode, companies, customers, medicines, onSaved, initialStoreId = '', readOnly = false, canCancel = false }) {
  const [records, setRecords] = useState([]), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false), [loading, setLoading] = useState(false), [search, setSearch] = useState('');
  const [party, setParty] = useState(initialStoreId), [partyType, setPartyType] = useState('customer'), [balance, setBalance] = useState(0);
  const [lines, setLines] = useState([blank()]), [paymentMode, setPaymentMode] = useState('credit'), [paid, setPaid] = useState(0);
  const [invoice, setInvoice] = useState(null), [reference, setReference] = useState('');
  const [stockStatus, setStockStatus] = useState('all');
  const purchase = mode === 'purchases';
  const billing = purchase || mode === 'sales';
  const parties = purchase || partyType === 'company' && mode === 'statements' ? companies : customers;
  const load = async signal => {
    setLoading(true); setError('');
    try {
      if (mode === 'statements' && !party) { setRecords([]); return; }
      const path = { inventory: '/inventory/batches', purchases: '/purchases', sales: '/sales', statements: `/ledgers/${partyType}/${party}` }[mode];
      const { data } = await api.get(path, { signal, params: mode === 'sales' && party ? { customerId: party } : undefined });
      setRecords(mode === 'statements' ? data.data.entries : data.data);
      if (mode === 'statements') setBalance(data.data.currentBalance);
    } catch (e) { if (!signal?.aborted) setError(e.response?.data?.message || 'Unable to load records. Please retry.'); }
    finally { if (!signal?.aborted) setLoading(false); }
  };
  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [mode, party, partyType]);
  const changeLine = (index, key, value) => setLines(previous => previous.map((line, i) => {
    if (i !== index) return line;
    if (key === 'medicineId') {
      const med = medicines.find(m => m._id === value);
      return { ...line, medicineId: value, rate: purchase ? med?.pricing?.costPerBox ?? '' : med?.pricing?.tpPerBox ?? '', discount: med?.pricing?.defaultTradeDiscount || 0 };
    }
    return { ...line, [key]: value };
  }));
  const total = lines.reduce((sum, line) => {
    const afterTrade = Number(line.boxes) * Number(line.rate) * (1 - Number(line.discount) / 100);
    return sum + (purchase ? afterTrade * (1 - Number(line.cashDiscount) / 100) : afterTrade);
  }, 0);
  const saveBill = async e => {
    e.preventDefault(); if (busy) return; setBusy(true); setError(''); setNotice('');
    try {
      const items = lines.map(line => purchase ? {
        medicineId: line.medicineId, packagingBought: { boxes: Number(line.boxes), cartons: 0 },
        bonusBoxes: Number(line.bonusBoxes), costPriceBox: Number(line.rate), tradeDiscountPercent: Number(line.discount),
        cashDiscountPercent: Number(line.cashDiscount), batchNumber: line.batchNumber, expiryDate: line.expiryDate
      } : {
        medicineId: line.medicineId, boxes: Number(line.boxes), bonusBoxes: Number(line.bonusBoxes),
        tpPriceBox: Number(line.rate), discountPercent: Number(line.discount)
      });
      const { data } = await api.post(purchase ? '/purchases' : '/sales', {
        [purchase ? 'companyId' : 'customerId']: party, items, paymentMode,
        paidAmount: paymentMode === 'cash' ? 0 : Number(paid), ...(purchase && reference ? { billNumber: reference } : {})
      });
      setNotice(`${data.message}${data.creditWarning ? ' — ' + data.creditWarning : ''}`);
      setLines([blank()]); setPaid(0); setReference(''); await load(); onSaved();
    } catch (e) { setError(e.response?.data?.message || 'Bill could not be saved.'); }
    finally { setBusy(false); }
  };
  const exportCsv = () => {
    const keys = mode === 'inventory' ? ['batchNumber', 'expiryDate', 'totalBoxesAvailable', 'costPriceBox', 'tpPriceBox', 'warehouseRack'] : mode === 'statements' ? ['date', 'referenceNo', 'description', 'debit', 'credit', 'balanceAfter'] : ['invoiceNumber', 'billNumber', 'invoiceDate', 'billDate', 'netAmount', 'paidAmount', 'creditAmount'];
    const escape = value => '"' + String(value ?? '').replace(/^[=+@-]/, "'$&").replaceAll('"', '""') + '"';
    const csv = [keys, ...records.map(r => keys.map(k => r[k]))].map(row => row.map(escape).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' }));
    const a = document.createElement('a'); a.href = url; a.download = `${mode}-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); URL.revokeObjectURL(url);
  };
  const filtered = records.filter(r => (mode !== 'sales' || !party || String(r.customer?._id || r.customer) === party) && JSON.stringify(r).toLowerCase().includes(search.toLowerCase()) && (mode !== 'inventory' || stockStatus === 'all' || (stockStatus === 'damaged' ? r.isDamaged : !r.isDamaged && r.expiryStatus === stockStatus)));
  const lowStock = medicines.filter(m => Number(m.totalStockBoxes || 0) <= Number(m.reorderLevelBoxes || 0));
  return <section className="space-y-5 bg-[var(--bg-surface)] rounded-2xl border border-[var(--border)] p-5">
    <div className="flex flex-wrap gap-3 items-center justify-between"><h2 className="text-xl font-bold">{{ inventory: 'Batch stock & expiry', purchases: 'Receive company stock', sales: 'Wholesale sales & invoices', statements: 'Party statements' }[mode]}</h2><div className="flex gap-2"><button className={button} onClick={() => load()} disabled={loading}>Refresh</button><button className={button} onClick={exportCsv}>Export CSV</button></div></div>
    {error && <p role="alert" className="p-3 rounded-lg bg-[var(--danger-soft)] text-[var(--danger-text)]">{error}</p>}
    {notice && <p role="status" className="p-3 rounded-lg bg-[var(--primary-soft)] text-[var(--primary)]">{notice}</p>}
    {mode === 'inventory' && <div className="space-y-4"><div className="grid sm:grid-cols-3 gap-3">{[['Expired batches', records.filter(r => r.expiryStatus === 'expired').length], ['Expires within 30 days', records.filter(r => r.expiryStatus === 'near_30_days').length], ['Medicines to reorder', lowStock.length]].map(([label, count]) => <div key={label} className="rounded-xl bg-[var(--bg-subtle)] p-4"><p className="text-[var(--text-secondary)]">{label}</p><strong className="text-2xl">{count}</strong></div>)}</div><label>Batch status<select className={field} value={stockStatus} onChange={e => setStockStatus(e.target.value)}>{[['all', 'All batches'], ['expired', 'Expired'], ['near_30_days', 'Expiry within 30 days'], ['near_90_days', 'Expiry in 31–90 days'], ['valid', 'Valid beyond 90 days'], ['damaged', 'Quarantined']].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><details><summary className="cursor-pointer text-[var(--warning-text)]">Reorder list ({lowStock.length})</summary><Table headers={['Medicine', 'Company', 'Sellable boxes', 'Reorder level', 'Shortfall']} rows={lowStock.map(m => [m.brandName, m.company?.name, m.totalStockBoxes || 0, m.reorderLevelBoxes, Math.max(0, m.reorderLevelBoxes - (m.totalStockBoxes || 0))])} /></details></div>}
    {billing && !readOnly && <form onSubmit={saveBill} className="space-y-4">
      <div className="grid sm:grid-cols-3 gap-3"><label>{purchase ? 'Company' : 'Medical store'}<select required className={field} value={party} onChange={e => { setParty(e.target.value); if (purchase) setLines([blank()]); }}><option value="">{purchase ? 'Select company' : 'Select medical store'}</option>{parties.filter(p => p.isActive !== false).map(p => <option key={p._id} value={p._id}>{p.name || p.storeName}</option>)}</select></label>{purchase && <label>Supplier bill number (optional)<input className={field} value={reference} onChange={e => setReference(e.target.value)} /></label>}</div>
      {lines.map((line, i) => <div key={i} className="grid sm:grid-cols-4 lg:grid-cols-8 gap-2 border border-[var(--border-strong)] rounded-xl p-3">
        <label className="sm:col-span-2">Medicine<select required className={field} value={line.medicineId} onChange={e => changeLine(i, 'medicineId', e.target.value)}><option value="">Select medicine</option>{medicines.filter(m => m.isActive !== false && (!purchase || String(m.company?._id || m.company) === party)).map(m => <option value={m._id} key={m._id}>{[m.brandName, m.strength].filter(Boolean).join(' ')}</option>)}</select></label>
        {[
          ['boxes', 'Boxes', 1, undefined, 1],
          ['bonusBoxes', 'Free boxes', 0, undefined, 1],
          ['rate', 'Rs / box', 0, undefined, 0.01],
          ['discount', purchase ? 'Trade discount %' : 'Discount %', 0, 100, 0.01],
          ...(purchase ? [['cashDiscount', 'Cash discount %', 0, 100, 0.01]] : [])
        ].map(([key, label, min, max, step]) => <label key={key}>{label}<input required type="number" className={field} min={min} max={max} step={step} value={line[key]} onChange={e => changeLine(i, key, e.target.value)} /></label>)}
        {purchase && <><label>Batch<input required className={field} value={line.batchNumber} onChange={e => changeLine(i, 'batchNumber', e.target.value)} /></label><label>Expiry<input required type="date" className={field} value={line.expiryDate} onChange={e => changeLine(i, 'expiryDate', e.target.value)} /></label></>}
        <button type="button" className="text-[var(--danger-text)]" disabled={lines.length === 1} onClick={() => setLines(lines.filter((_, j) => j !== i))}>Remove line</button>
      </div>)}
      <button type="button" className={button} onClick={() => setLines([...lines, blank()])}>Add medicine</button>
      <div className="flex flex-wrap gap-4 items-end"><label>Payment<select className={field} value={paymentMode} onChange={e => setPaymentMode(e.target.value)}>{['credit', 'cash', 'cheque', 'online'].map(m => <option key={m}>{m}</option>)}</select></label>{paymentMode !== 'cash' && <label>Paid now<input type="number" min="0" max={Math.round(total * 100) / 100} step="0.01" className={field} value={paid} onChange={e => setPaid(e.target.value)} /></label>}<p className="py-2">Net: <strong>Rs {money(total)}</strong> · Due: Rs {money(paymentMode === 'cash' ? 0 : total - Number(paid))}</p><button disabled={busy} className={button}>{busy ? 'Saving…' : purchase ? 'Receive stock & save bill' : 'Create invoice'}</button></div>
      {!purchase && <p className="text-sm text-[var(--text-secondary)]">Stock is allocated from the earliest valid expiry first. Expired and damaged batches cannot be sold.</p>}
    </form>}
    {mode === 'statements' && <div className="flex flex-wrap gap-3 items-end"><label>Party type<select className={field} value={partyType} onChange={e => { setPartyType(e.target.value); setParty(''); setBalance(0); }}><option value="customer">Medical store</option><option value="company">Company</option></select></label><label>Party<select className={field} value={party} onChange={e => setParty(e.target.value)}><option value="">Select party</option>{parties.map(p => <option key={p._id} value={p._id}>{p.name || p.storeName}</option>)}</select></label>{party && <p>Current balance: Rs {money(balance)}</p>}</div>}
    <input aria-label="Search records" placeholder="Search records…" className={field} value={search} onChange={e => setSearch(e.target.value)} />
    {loading ? <p role="status">Loading…</p> : mode === 'inventory' ? <Table headers={['Medicine', 'Batch', 'Expiry', 'Boxes', 'Cost / box', 'Trade price', 'Rack', 'Status']} rows={filtered.map(r => [r.medicine?.brandName, r.batchNumber, date(r.expiryDate), r.totalBoxesAvailable, money(r.costPriceBox), money(r.tpPriceBox), r.warehouseRack, r.isDamaged ? 'Quarantined' : r.expiryStatus.replaceAll('_', ' ')])} /> : mode === 'statements' ? <Table headers={['Date', 'Reference', 'Description', 'Debit', 'Credit', 'Balance']} rows={filtered.map(r => [date(r.date), r.referenceNo, r.description, money(r.debit), money(r.credit), money(r.balanceAfter)])} /> : <Table headers={['Bill', 'Date', 'Party', 'Net', 'Paid', 'Due', 'Details']} rows={filtered.map(r => [r.invoiceNumber || r.billNumber, date(r.invoiceDate || r.billDate), r.customer?.storeName || r.company?.name, money(r.netAmount), money(r.paidAmount), r.cancelledAt ? 'Cancelled' : money(r.creditAmount ?? (r.netAmount - r.paidAmount)), <button className="text-[var(--primary)]" onClick={() => setInvoice(r)}>View / print</button>])} />}
    {invoice?.invoiceNumber && <InvoicePrintModal key={invoice._id} invoice={invoice} isOpen onClose={() => setInvoice(null)}
      onCancelInvoice={canCancel ? async reason => {
        await api.post(`/sales/${invoice._id}/cancel`, { reason });
        setInvoice(null);
        setNotice('Invoice cancelled. Stock and ledger reversal recorded.');
        await load();
        onSaved();
      } : undefined} />}
    {invoice && !invoice.invoiceNumber && <div className="fixed inset-0 z-50 bg-black/50 overflow-auto p-5"><article id="operation-invoice" className="max-w-4xl mx-auto bg-white text-[var(--text-primary)] p-8 rounded-xl"><div className="flex justify-between mb-5 print:hidden"><button onClick={() => window.print()}>Print / save PDF</button><button onClick={() => setInvoice(null)}>Close</button></div><h2 className="text-2xl font-bold">{invoice.invoiceNumber ? 'Wholesale sales invoice' : 'Purchase receipt'}</h2><p>{invoice.invoiceNumber || invoice.billNumber} · {date(invoice.invoiceDate || invoice.billDate)}</p><p className="my-3">{invoice.customer?.storeName || invoice.company?.name} · {invoice.customer?.address || invoice.company?.address}</p><Table headers={['Medicine', 'Batch', 'Expiry', 'Boxes', 'Free', 'Rate', 'Discount', 'Amount']} rows={invoice.items.map(l => [l.medicine?.brandName, l.batchNumber, date(l.expiryDate), l.quantityBoxes ?? l.totalBoxes, l.bonusBoxes, money(l.tpPriceBox && invoice.invoiceNumber ? l.tpPriceBox : l.costPriceBox), `${l.discountPercent ?? l.tradeDiscountPercent}%`, money(l.lineTotal)])} /><p className="mt-5 font-bold">Total Rs {money(invoice.netAmount)} · Paid Rs {money(invoice.paidAmount)} · Due Rs {money(invoice.netAmount - invoice.paidAmount)}</p><p>{invoice.notes}</p></article></div>}
  </section>;
}
