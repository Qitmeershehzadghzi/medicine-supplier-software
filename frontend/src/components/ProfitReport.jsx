import Period from './Period';
import React, { useEffect, useState } from 'react';
import api from '../api/client';

export default function ProfitReport() {
  const [range,setRange]=useState({}), [report, setReport] = useState(null), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  useEffect(()=>{
    const controller=new AbortController();
    const {signal}=controller;
    setBusy(true);setReport(null);setError('');
    api.get('/reports/daily-sales',{signal,params:{...range,view:'summary'}})
      .then(({data})=>{if(!signal.aborted)setReport(data.data.summary.financials);})
      .catch(e=>{if(!signal.aborted)setError(e.response?.data?.message||'Unable to load profit.');})
      .finally(()=>{if(!signal.aborted)setBusy(false);});
    return ()=>controller.abort();
  },[range]);
  return <section className="bg-[var(--bg-surface)] rounded-2xl p-5 space-y-5"><h2 className="text-xl font-bold">Profit & loss</h2><Period value={range} onApply={setRange}/>{busy&&<p role="status">Calculating profit…</p>}{error && <p role="alert" className="text-[var(--danger-text)]">{error}</p>}{report && <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">{[['invoicedSales', 'Invoiced sales'], ['returnCredits', 'Customer return credits'], ['netSales', 'Net sales'], ['invoiceProfit', 'Invoice gross profit'], ['returnProfitImpact', 'Return profit adjustment'], ['stockLoss', 'Damage / leakage loss'], ['operatingExpenses', 'Operating expenses'], ['operatingProfit', 'Net operating profit']].map(([key, label]) => <div key={key} className="p-4 rounded-xl bg-[var(--bg-app)] border border-[var(--border)]"><p className="text-sm text-[var(--text-secondary)]">{label}</p><strong className="text-xl">Rs {Number(report[key]).toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong></div>)}</div>}<p className="text-sm text-[var(--text-secondary)]">Uses the dates of invoices, return notes, stock losses and expenses. Profit adjustments are recorded for new return notes; older records may require reconciliation.</p></section>;
}
