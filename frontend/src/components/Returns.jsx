import Period, {pakistanDate} from './Period';
import React, { useEffect, useState } from 'react';
import api from '../api/client';

export default function Returns({ customers, companies, onSaved }) {
  const [type, setType] = useState('sales'), [party, setParty] = useState(''), [batches, setBatches] = useState([]);
  const [batchId, setBatchId] = useState(''), [quantity, setQuantity] = useState(1), [rate, setRate] = useState('');
  const [reason, setReason] = useState('near_expiry'), [remarks, setRemarks] = useState('');
  const [claims, setClaims] = useState([]), [busy, setBusy] = useState(false), [message, setMessage] = useState('');
  const style = 'bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-lg p-2 w-full';
  const [range,setRange]=useState({});
  const refresh = async (signal, includeStock=true) => {
    try {
      const results = await Promise.all([includeStock && api.get('/inventory/batches?includeEmpty=true',{signal}), api.get('/returns',{params:range,signal})]);
      if(signal?.aborted)return;
      if(includeStock) setBatches(results[0].data.data); setClaims(results[1].data.data);
    } catch(e) { if(!signal?.aborted) setMessage(e.response?.data?.message || 'Unable to load returns'); }
  };
  useEffect(()=>{const c=new AbortController();setClaims([]);refresh(c.signal,batches.length===0);return ()=>c.abort()},[range]);
  const selected = batches.find(b => b._id === batchId);
  const submit = async e => {
    e.preventDefault(); setMessage('');
    if (!selected?.medicine) { setMessage('This batch has no medicine record, so it cannot be returned. Refresh and choose another batch.'); return; }
    setBusy(true);
    try {
      const { data } = await api.post(`/returns/${type}-return`, {
        [type === 'sales' ? 'customerId' : 'companyId']: party,
        items: [{ medicineId: selected.medicine._id, batchNumber: selected.batchNumber, expiryDate: selected.expiryDate, quantityBoxes: Number(quantity), ratePerBox: Number(rate), reason }], remarks
      });
      setMessage(data.message); setQuantity(1); setRemarks(''); await refresh(); onSaved();
    } catch(e) { setMessage(e.response?.data?.message || 'Return could not be processed'); }
    finally { setBusy(false); }
  };
  return <section className="p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border)] space-y-5"><h2 className="text-xl font-bold">Returns & company claims</h2>
    {message && <p role="status" className="p-3 bg-[var(--bg-subtle)] rounded-lg">{message}</p>}
    <p className="text-[var(--text-secondary)] text-sm">Customer returns create a credit note. Supplier claims remove stock and reduce the company payable. Damaged or expired customer returns stay outside sellable inventory.</p>
    <form onSubmit={submit} className="grid sm:grid-cols-3 gap-4">
      <label>Return type<select className={style} value={type} onChange={e => { setType(e.target.value); setParty(''); setBatchId(''); }}><option value="sales">From medical store</option><option value="purchase">To company</option></select></label>
      <label>Party<select required className={style} value={party} onChange={e => { setParty(e.target.value); setBatchId(''); }}><option value="">Select party</option>{(type === 'sales' ? customers : companies).map(p => <option key={p._id} value={p._id}>{p.storeName || p.name}</option>)}</select></label>
      <label>Medicine / batch<select required className={style} value={batchId} onChange={e => { setBatchId(e.target.value); const b = batches.find(b => b._id === e.target.value); setRate(type === 'sales' ? b?.tpPriceBox ?? '' : b?.costPriceBox ?? ''); }}><option value="">Select batch</option>{batches.filter(b => type === 'sales' || b.totalBoxesAvailable > 0 && String(b.supplierCompany?._id || b.supplierCompany) === party).map(b => <option key={b._id} value={b._id}>{b.medicine?.brandName} / {b.batchNumber} ({b.totalBoxesAvailable} boxes)</option>)}</select></label>
      <label>Boxes<input required min="1" step="1" type="number" className={style} value={quantity} onChange={e => setQuantity(e.target.value)} /></label>
      <label>Credit rate / box<input required min="0.01" step="0.01" type="number" className={style} value={rate} onChange={e => setRate(e.target.value)} /></label>
      <label>Reason<select className={style} value={reason} onChange={e => setReason(e.target.value)}>{['near_expiry', 'expired', 'damaged', 'slow_moving', 'excess_stock', 'wrong_supply'].map(r => <option key={r} value={r}>{r.replaceAll('_', ' ')}</option>)}</select></label>
      <label className="sm:col-span-2">Remarks<input className={style} value={remarks} onChange={e => setRemarks(e.target.value)} /></label>
      <button disabled={busy || !selected} className="bg-[var(--btn-primary)] rounded-lg p-2 disabled:opacity-40">{busy ? 'Processing…' : 'Process return & post note'}</button>
    </form>
    <Period value={range} onApply={setRange}/>
    <div className="overflow-x-auto"><table className="w-full text-sm text-left"><thead><tr>{['Claim / note', 'Party', 'Type', 'Amount', 'Status'].map(h => <th className="p-3" key={h}>{h}</th>)}</tr></thead><tbody>{claims.map(c => <tr key={c._id} className="border-t border-[var(--border)]"><td className="p-3">{pakistanDate(c.claimDate)} · {c.claimNumber}<br />{c.creditDebitNoteNo}</td><td>{c.customer?.storeName || c.company?.name}</td><td>{c.returnType.replaceAll('_', ' ')}</td><td>Rs {Number(c.totalAmount).toLocaleString('en-PK')}</td><td>{c.status}</td></tr>)}</tbody></table>{!claims.length && <p className="p-3 text-[var(--text-secondary)]">No returns recorded.</p>}</div>
  </section>;
}
