import ExportCsv from './ExportCsv';
import Period, { pakistanDate } from './Period';
import { followWorkspaceLink } from '../useWorkspaceLocation.js';
import InvoicePrintModal from './InvoicePrintModal';
import InvoiceEditor from './InvoiceEditor';
import ReceiveStockForm from './ReceiveStockForm';
import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import api from '../api/client';
import { workspacePaths } from '../workspaceRoutes.js';
import { SearchSelect } from './ui/SearchSelect';

const currency=new Intl.NumberFormat('en-PK',{minimumFractionDigits:2,maximumFractionDigits:2});
const money = value => currency.format(Number(value||0));
const date = value => value ? pakistanDate(value) : '—';
const field = 'block min-h-[44px] min-w-0 w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-lg p-2 text-base';
const button = 'min-h-[44px] px-4 py-2 rounded-lg bg-[var(--btn-primary)] text-white disabled:opacity-40';
const statementHeaders = ['Date', 'Reference', 'Description', 'Debit', 'Credit'];
const statementRow = entry => [date(entry.date), entry.referenceNo, entry.description, money(entry.debit), money(entry.credit), money(entry.balanceAfter)];
function Table({headers,rows}) {
  // Only the read-only reorder list can exceed the server's 50-row page size.
  const virtual=rows.length>100;
  const [offset,setOffset]=useState(0);
  const start=virtual?Math.min(Math.max(0,offset-5),rows.length-20):0;
  const end=virtual?Math.min(rows.length,start+25):rows.length;
  const spacer=n=>n>0?<tr aria-hidden="true"><td colSpan={headers.length} style={{height:n*48,padding:0}}/></tr>:null;
  return <div className="overflow-x-auto" tabIndex={virtual?0:undefined}
    style={virtual?{maxHeight:480}:undefined}
    onScroll={virtual?e=>setOffset(Math.floor(e.currentTarget.scrollTop/48)):undefined}>
    <table className="w-full text-sm text-left" aria-rowcount={rows.length+1}>
      <thead><tr>{headers.map(h=><th key={h} className="p-3 text-[var(--text-secondary)] border-b border-[var(--border-strong)]">{h}</th>)}</tr></thead>
      <tbody>{spacer(start)}
        {rows.slice(start,end).map((r,i)=><tr key={i+start} aria-rowindex={start+i+2}
          tabIndex={virtual||r.some(c=>React.isValidElement(c))?undefined:-1}>
          {r.map((c,j)=><td key={j} style={virtual?{height:48,whiteSpace:'nowrap',paddingBlock:0}:undefined}
            className="p-3 border-b border-[var(--border)]">{c}</td>)}
        </tr>)}
        {spacer(rows.length-end)}
      </tbody>
    </table>
    {!rows.length&&<p className="p-6 text-[var(--text-secondary)]">No records found.</p>}
  </div>;
}
export default function Operations({ mode, companies, customers, medicines, onSaved, readOnly = false, reportOnly = false, canCancel = false,
  canManageCatalog = false, initialMedicineId = '', catalogLoading = false, initialStore = '', customerReport = false }) {
  const [records, setRecords] = useState([]), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false), [search, setSearch] = useState('');
  const [party, setParty] = useState(mode === 'sales' || customerReport ? initialStore : ''), [partyType, setPartyType] = useState('customer'), [balance, setBalance] = useState(0);
  const [invoice, setInvoice] = useState(null);
  const [editing, setEditing] = useState(false);
  const [opening, setOpening] = useState('');
  const [page, setPage] = useState(1), [hasMore, setHasMore] = useState(false);
  const [registerSearch, setRegisterSearch] = useState('');
  const [stockStatus, setStockStatus] = useState('all');
  const parties = mode === 'purchases' ? companies : partyType === 'company' && mode === 'statements' ? companies : customers;
  const customerOptions = React.useMemo(() => customerReport ? customers.map(store => ({
    id: store._id, label: store.storeName, sublabel: store.routeArea, searchText: store.phone
  })) : [], [customerReport, customers]);
  const initialMedicine = initialMedicineId ? medicines.find(item => item._id === initialMedicineId && item.isActive) : undefined;
  const [counts,setCounts]=useState({});
  const [range,setRange] = useState({});
  const [totals,setTotals] = useState(null);
  const [revision,setRevision] = useState(0);
  const register = mode !== 'inventory';
  const path = {inventory:'/inventory/batches',purchases:'/purchases',sales:'/sales',statements:`/ledgers/${partyType}/${encodeURIComponent(party)}`}[mode];
  const params = register ? {view:'register',...range,search:registerSearch||undefined,
    customerId:mode==='sales'&&party||undefined,companyId:mode==='purchases'&&party||undefined} : {...range,status:stockStatus,search:registerSearch||undefined};
  const load = () => setRevision(v=>v+1);
  const changeParty = id => { setParty(id); setPage(1); setTotals(null); };
  useEffect(()=>{
    const controller=new AbortController();
    const {signal}=controller;
    setError(''); setRecords([]); setHasMore(false); setCounts({});
    if(mode==='statements'&&!party){setLoading(false);return;}
    setLoading(true);
    api.get(path,{signal,params:{...params,page,summary:mode==='statements'?'1':undefined,totals:page===1?'1':undefined}})
      .then(({data})=>{
        if(signal.aborted) return;
        setRecords(mode==='statements'?data.data.entries:data.data);
        setHasMore(Boolean(data.hasMore));
        if(page===1) setTotals(data.totals);
        setCounts(data.summary||data.data.summary||{});
        if(mode==='statements') setBalance(data.data.currentBalance);
      })
      .catch(e=>{if(!signal.aborted){setTotals(null);setError(e.response?.data?.message||'Unable to load records.');}})
      .finally(()=>{if(!signal.aborted)setLoading(false);});
    return ()=>controller.abort();
  },[mode,party,partyType,page,registerSearch,range,revision,stockStatus]);
  useEffect(()=>{
    if(search.trim()===registerSearch) return;
    const timer=setTimeout(()=>{setRegisterSearch(search.trim());setPage(1);},250);
    return ()=>clearTimeout(timer);
  },[register,search,registerSearch]);
    const keys = mode === 'inventory' ? ['batchNumber', 'expiryDate', 'totalBoxesAvailable', 'costPriceBox', 'tpPriceBox', 'warehouseRack'] : mode === 'statements' ? ['date', 'referenceNo', 'description', 'debit', 'credit', 'balanceAfter'] : ['invoiceNumber', 'billNumber', 'invoiceDate', 'billDate', 'netAmount', 'paidAmount', 'creditAmount'];
  async function openInvoice(row) {

    if (opening) return;
    setOpening(row._id);
    setError('');
    try {
      const { data } = await api.get(path + '/' + row._id);
      setInvoice(data.data);
    } catch (err) { setError(err.response?.data?.message || 'Could not open the invoice. Please retry.'); }
    finally { setOpening(''); }
  }
  const filtered = records;
  const title = customerReport ? 'Customer Report' : reportOnly ? (mode === 'sales' ? 'Sales report' : 'Purchase report')
    : { inventory: 'Batch stock & expiry', purchases: 'Receive stock',
      sales: canCancel ? 'Correct or cancel sales invoices' : 'Wholesale sales & invoices', statements: 'Party System' }[mode];
  const lowStock = React.useMemo(()=>mode==='inventory'?medicines.filter(m => Number(m.totalStockBoxes || 0) <= Number(m.reorderLevelBoxes || 0)):[],[mode,medicines]);
  const selectedStore = customerReport && customers.find(store => store._id === party);
  const reportReady = customerReport && selectedStore && !loading && !error && search.trim() === registerSearch && records.length > 0;
  const ledgerHeaders = [...statementHeaders, customerReport ? 'Posted balance' : 'Balance'];
  return <section className="min-w-0 space-y-5 bg-[var(--bg-surface)] rounded-2xl border border-[var(--border)] p-4 sm:p-5">
    <div className="flex flex-wrap gap-3 items-center justify-between"><h2 className="text-xl font-bold">{title}</h2><div className="flex gap-2"><button className={button} onClick={() => load()} disabled={loading}>Refresh</button><ExportCsv className={button} disabled={loading || search.trim()!==registerSearch || (mode==='statements'&&!party)} mode={mode} path={path} params={params} fields={keys}/></div></div>
    {error && <p role="alert" className="p-3 rounded-lg bg-[var(--danger-soft)] text-[var(--danger-text)]">{error}</p>}
    {notice && <p role="status" className="p-3 rounded-lg bg-[var(--primary-soft)] text-[var(--primary)]">{notice}</p>}
    {mode === 'inventory' && <div className="space-y-4"><div className="grid sm:grid-cols-3 gap-3">{[['Expired batches', counts.expired??0], ['Expires within 30 days', counts.near??0], ['Medicines to reorder', lowStock.length]].map(([label, count]) => <div key={label} className="rounded-xl bg-[var(--bg-subtle)] p-4"><p className="text-[var(--text-secondary)]">{label}</p><strong className="text-2xl">{count}</strong></div>)}</div><label>Batch status<select className={field} value={stockStatus} onChange={e => {setPage(1);setStockStatus(e.target.value)}}>{[['all', 'All batches'], ['expired', 'Expired'], ['near_30_days', 'Expiry within 30 days'], ['near_90_days', 'Expiry in 31–90 days'], ['valid', 'Valid beyond 90 days'], ['damaged', 'Quarantined']].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><details><summary className="cursor-pointer text-[var(--warning-text)]">Reorder list ({lowStock.length})</summary><Table headers={['Medicine', 'Company', 'Sellable boxes', 'Reorder level', 'Shortfall']} rows={lowStock.map(m => [m.brandName, m.company?.name, m.totalStockBoxes || 0, m.reorderLevelBoxes, Math.max(0, m.reorderLevelBoxes - (m.totalStockBoxes || 0))])} /></details></div>}
    {mode === 'purchases' && !reportOnly && (initialMedicineId && !initialMedicine
      ? (catalogLoading ? <p role="status">Loading medicine…</p> : <div className="space-y-2">
        <p role="alert">This medicine is unavailable for restocking. Check the medicine or supplier in Company Stock.</p>
        <a className="stock-batch-link" onClick={followWorkspaceLink} href={workspacePaths.inventory}>Company stock</a>
      </div>)
      : <ReceiveStockForm key={initialMedicine?._id || 'delivery'} companies={companies} medicines={medicines} initialMedicine={initialMedicine}
        canManageCatalog={canManageCatalog} onSaved={() => { load(); onSaved?.(); }} />)}
    {mode === 'purchases' && !reportOnly && <h3 className="text-base font-bold">Recent purchases</h3>}
    {mode === 'inventory' && <div className="flex flex-wrap gap-2">
      <a className="stock-batch-link" onClick={followWorkspaceLink} href={workspacePaths.inventory}>Company stock</a>
      <a className={button + ' inline-flex items-center'} onClick={followWorkspaceLink} href={workspacePaths.purchases}>Receive stock</a>
    </div>}
    {mode === 'sales' && !readOnly && <div className="flex flex-wrap items-end justify-between gap-3">
      <label className="grid min-w-0 gap-1">Medical store
        <select className={field} value={party} onChange={e => { changeParty(e.target.value); }}>
          <option value="">All stores</option>{customers.map(store => <option value={store._id} key={store._id}>{store.storeName}</option>)}
        </select>
      </label>
      {!reportOnly && !canCancel && <a className={button + ' inline-flex items-center'} onClick={followWorkspaceLink} href={workspacePaths.billing + (party ? '?store=' + encodeURIComponent(party) : '')}>New invoice</a>}
    </div>}
    {customerReport && <div className="flex flex-wrap items-end gap-3">
      <SearchSelect className="w-full sm:w-72" label="Medical store" placeholder="Search name, route or phone"
        items={customerOptions} value={party} onChange={changeParty} showAvatar={false} />
      {selectedStore && <a className="stock-batch-link" onClick={followWorkspaceLink}
        href={workspacePaths.sales_report + '?store=' + encodeURIComponent(party)}>Sales invoices for this store</a>}
      {reportReady && <button type="button" className={button} onClick={() => window.print()}>Print this page / save PDF</button>}
    </div>}
    {mode === 'statements' && !customerReport && <div className="flex flex-wrap gap-3 items-end"><label>Party type<select className={field} value={partyType} onChange={e => { setPartyType(e.target.value); changeParty(''); setBalance(0); }}><option value="customer">Medical store</option><option value="company">Company</option></select></label><label>Party<select className={field} value={party} onChange={e => changeParty(e.target.value)}><option value="">Select party</option>{parties.map(p => <option key={p._id} value={p._id}>{p.name || p.storeName}</option>)}</select></label>{party && <p>Current balance (all dates): Rs {money(balance)}</p>}</div>}
    {mode==='purchases' && <label>Supplier<select className={field} value={party} onChange={e=>changeParty(e.target.value)}>
      <option value="">All suppliers</option>{companies.map(c=><option key={c._id} value={c._id}>{c.name}</option>)}
    </select></label>}
    {!register && <h3>Batch expiry dates</h3>}
    <Period value={range} label={customerReport ? 'Customer report date range' : mode === 'statements' ? 'Party statement date range' : undefined}
      onApply={dates=>{setRange(dates);setPage(1);setTotals(null);}} />
    {mode==='statements' && party && !loading && !error && counts.count!=null && <p>Matching entries {counts.count} · Debit Rs {money(counts.debit)} · Credit Rs {money(counts.credit)}</p>}
    {customerReport && party && !loading && !error && counts.count != null && <p>Current balance (all dates): Rs {money(balance)}</p>}
    {reportReady && typeof document !== 'undefined' && createPortal(
      <article id="printable-customer-report">
        <h1>Customer Report</h1>
        <p>{selectedStore.storeName}{selectedStore.routeArea && ` · ${selectedStore.routeArea}`}</p>
        <p>{range.startDate || 'Beginning'} to {range.endDate || 'Latest'} (PKT) · Register page {page}</p>
        {registerSearch && <p>Search: {registerSearch}</p>}
        <p>All matching entries: {counts.count} · Debit Rs {money(counts.debit)} · Credit Rs {money(counts.credit)}</p>
        <p>Current balance (all dates): Rs {money(balance)}</p>
        <Table headers={ledgerHeaders} rows={records.map(statementRow)} />
      </article>, document.body)}
    {totals && <section aria-label="Period totals" className="space-y-2">
      <h3 className="font-bold">{mode==='sales'?'Sales by medical store':'Supplier purchases'} · {party?parties.find(p=>p._id===party)?.storeName || companies.find(p=>p._id===party)?.name:'All parties'}</h3>
      <div className="period-cards">{[['Bills',totals.count],['Invoiced',totals.billed],['Returns',totals.returned],[mode==='sales'?'Net sales':'Net purchases',totals.net]].map(([label,n])=>
        <div key={label}>{label}<strong>{label==='Bills'?n:'Rs '+money(n)}</strong></div>)}</div>
      <small>Totals include all pages for this period. Cancelled bills are excluded. Search filters the rows only.</small>
    </section>}
    <input aria-label="Search records"  placeholder={mode === 'sales' ? 'Search bill, store, medicine or =exact invoice' : mode==='purchases'?'Search bill number':mode==='statements'?'Search reference or description':'Search records'} maxLength={mode === 'sales' ? 120 : undefined} className={field} value={search} onChange={e => setSearch(e.target.value)} />
    {loading ? <p role="status">Loading…</p> : mode === 'inventory' ? <Table headers={['Medicine', 'Batch', 'Expiry', 'Boxes', 'Cost / box', 'Trade price', 'Rack', 'Status']} rows={filtered.map(r => [r.medicine?.brandName, r.batchNumber, date(r.expiryDate), r.totalBoxesAvailable, money(r.costPriceBox), money(r.tpPriceBox), r.warehouseRack, r.isDamaged ? 'Quarantined' : r.expiryStatus.replaceAll('_', ' ')])} /> : mode === 'statements' ? <Table headers={ledgerHeaders} rows={filtered.map(statementRow)} /> : <Table headers={['Bill', 'Date', 'Party', 'Net', 'Paid', 'Due', 'Details']} rows={filtered.map(r => [r.invoiceNumber || r.billNumber, date(r.invoiceDate || r.billDate), r.customer?.storeName || r.company?.name, money(r.netAmount), money(r.paidAmount), r.cancelledAt ? 'Cancelled' : money(r.creditAmount ?? (r.netAmount - r.paidAmount)), <button className="text-[var(--primary)]" disabled={Boolean(opening)} onClick={() => openInvoice(r)}>{opening === r._id ? "Opening…" : mode === "sales" ? "Open invoice" : "View purchase"}</button>])} />}
    {(page > 1 || hasMore) && <div className="flex flex-wrap items-center justify-end gap-2">
      <button className={button} disabled={loading || page === 1} onClick={() => setPage(current => current - 1)}>Previous</button>
      <span className="px-2 text-sm">Page {page}</span>
      <button className={button} disabled={loading || !hasMore} onClick={() => setPage(current => current + 1)}>Next</button>
    </div>}
    {editing && invoice && <InvoiceEditor invoice={invoice} onClose={() => setEditing(false)} onSaved={saved => {
      setInvoice(saved);
      setEditing(false);
      setNotice('Invoice corrected. Stock and ledger are up to date.');
      load();
      onSaved?.();
    }} />}
    {!editing && invoice?.invoiceNumber && <InvoicePrintModal key={invoice._id + ':' + (invoice.revision || 0)} invoice={invoice} isOpen onClose={() => setInvoice(null)}
      onEditInvoice={canCancel && invoice.deliveryStatus === 'pending' ? () => setEditing(true) : undefined}
      onCancelInvoice={canCancel ? async reason => {
        await api.post(`/sales/${invoice._id}/cancel`, { reason });
        setInvoice(null);
        setNotice('Invoice cancelled. Stock and ledger reversal recorded.');
        await load();
        onSaved();
      } : undefined} />}
    {invoice && !invoice.invoiceNumber && <div role="dialog" aria-modal="true" onKeyDown={e=>{if(e.key==='Escape')setInvoice(null)}} className="fixed inset-0 z-50 bg-black/50 overflow-auto p-5"><article id="operation-invoice" className="max-w-4xl mx-auto bg-white text-[var(--text-primary)] p-8 rounded-xl"><div className="flex justify-between mb-5 print:hidden"><button autoFocus onClick={() => window.print()}>Print / save PDF</button><button onClick={() => setInvoice(null)}>Close</button></div><h2 className="text-2xl font-bold">{invoice.invoiceNumber ? 'Wholesale sales invoice' : 'Purchase receipt'}</h2><p>{invoice.invoiceNumber || invoice.billNumber} · {date(invoice.invoiceDate || invoice.billDate)}</p><p className="my-3">{invoice.customer?.storeName || invoice.company?.name} · {invoice.customer?.address || invoice.company?.address}</p><Table headers={['Medicine', 'Batch', 'Expiry', 'Boxes', 'Free', 'Rate', 'Discount', 'Amount']} rows={invoice.items.map(l => [l.medicine?.brandName, l.batchNumber, date(l.expiryDate), l.quantityBoxes ?? l.totalBoxes, l.bonusBoxes, money(l.tpPriceBox && invoice.invoiceNumber ? l.tpPriceBox : l.costPriceBox), `${l.discountPercent ?? l.tradeDiscountPercent}%`, money(l.lineTotal)])} /><p className="mt-5 font-bold">Total Rs {money(invoice.netAmount)} · Paid Rs {money(invoice.paidAmount)} · Due Rs {money(invoice.netAmount - invoice.paidAmount)}</p><p>{invoice.notes}</p></article></div>}
  </section>;
}
