import React, { useEffect, useState } from 'react';
import api from '../api/client';

export default function ProfitReport() {
  const [start, setStart] = useState(''), [end, setEnd] = useState(''), [report, setReport] = useState(null), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const load = async () => {
    setBusy(true); setError('');
    try { const { data } = await api.get('/reports/daily-sales', { params: { startDate: start || undefined, endDate: end || undefined } }); setReport(data.data.summary.financials); }
    catch(e) { setError(e.response?.data?.message || 'Unable to load financial report'); }
    finally { setBusy(false); }
  };
  useEffect(() => { load(); }, []);
  return <section className="bg-[var(--bg-surface)] rounded-2xl p-5 space-y-5"><h2 className="text-xl font-bold">Profit & loss</h2><form className="flex flex-wrap gap-3 items-end" onSubmit={e => { e.preventDefault(); load(); }}><label>From<input type="date" className="block bg-[var(--bg-app)] rounded-lg p-2" value={start} onChange={e => setStart(e.target.value)} /></label><label>Through<input type="date" min={start || undefined} className="block bg-[var(--bg-app)] rounded-lg p-2" value={end} onChange={e => setEnd(e.target.value)} /></label><button disabled={busy} className="bg-[var(--btn-primary)] rounded-lg px-4 py-2">{busy ? 'Loading…' : 'Apply dates'}</button></form>{error && <p role="alert" className="text-[var(--danger-text)]">{error}</p>}{report && <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">{[['invoicedSales', 'Invoiced sales'], ['returnCredits', 'Customer return credits'], ['netSales', 'Net sales'], ['invoiceProfit', 'Invoice gross profit'], ['returnProfitImpact', 'Return profit adjustment'], ['stockLoss', 'Damage / leakage loss'], ['operatingExpenses', 'Operating expenses'], ['operatingProfit', 'Net operating profit']].map(([key, label]) => <div key={key} className="p-4 rounded-xl bg-[var(--bg-app)] border border-[var(--border)]"><p className="text-sm text-[var(--text-secondary)]">{label}</p><strong className="text-xl">Rs {Number(report[key]).toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong></div>)}</div>}<p className="text-sm text-[var(--text-secondary)]">Uses the dates of invoices, return notes, stock losses and expenses. Profit adjustments are recorded for new return notes; older records may require reconciliation.</p></section>;
}
