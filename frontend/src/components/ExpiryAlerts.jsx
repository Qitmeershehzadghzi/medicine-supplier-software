import ExportCsv from '../components/ExportCsv';
import Period,{pakistanDate} from './Period';
import { useEffect, useState } from 'react';
import api from '../api/client';

const groups = [
  { key:'later', label:'Beyond 90 days', color:'text-[var(--primary)]' },
  { key: 'expired', label: 'Expired', color: 'text-[var(--danger-text)]' },
  { key: 'near30Days', label: 'Expiring within 30 days', color: 'text-[var(--warning-text)]' },
  { key: 'near90Days', label: 'Expiring in 31–90 days', color: 'text-[var(--primary)]' }
];

export default function ExpiryAlerts() {
  const [range,setRange]=useState({});
  const [page,setPage]=useState(1);
  const [revision,refresh]=useState(0);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  async function load(signal) {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/inventory/expiry-alerts', { signal,params:{...range,page} });
      if(!signal.aborted)setData(response.data.data);
    } catch (err) {
      if (!signal?.aborted) setError(err.response?.data?.message || 'Could not load expiry alerts.');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    setData(null); load(controller.signal);
    return () => controller.abort();
  }, [range,page,revision]);

  return (
    <section className="space-y-5 rounded-2xl border border-[var(--border)] bg-[var(--bg-surface)] p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xl font-bold">Expiry Alerts</h2>
        <button type="button" onClick={() => refresh(v=>v+1)} disabled={loading}
          className="rounded-lg border border-[var(--border-strong)] px-4 py-2 text-sm disabled:opacity-50">
          Refresh
        </button>
      </div>
      <ExportCsv mode="expiry" path="/inventory/expiry-alerts" params={range} fields={['medicine','batchNumber','expiryDate','totalBoxesAvailable']}/>
      <Period value={range} onApply={dates=>{setPage(1);setRange(dates)}}/>
      <p>Default alerts cover expired stock and the next 90 days. Choose dates to check other expiries. Counts refer to this page.</p>
      {loading && !data && <p role="status">Loading stock batches…</p>}
      {error && <p role="alert" className="text-[var(--danger-text)]">{error}</p>}
      {data && groups.filter(g=>data[g.key] && (g.key!=='later'||data.later.length)).map(({ key, label, color }) => (
        <section key={key} className="space-y-2">
          <h3 className={`font-semibold ${color}`}>{label} ({data[key].length})</h3>
          {data[key].length === 0 ? <p className="text-sm text-[var(--text-secondary)]">No batches.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-[var(--text-secondary)]">
                  <tr>{['Medicine', 'Batch', 'Expiry date', 'Boxes in stock'].map(header =>
                    <th key={header} scope="col" className="px-3 py-2">{header}</th>
                  )}</tr>
                </thead>
                <tbody>
                  {data[key].map(batch => (
                    <tr key={batch._id} className="border-t border-[var(--border)]">
                      <td className="px-3 py-2">{batch.medicine?.brandName || 'Unknown medicine'}</td>
                      <td className="px-3 py-2">{batch.batchNumber}</td>
                      <td className={`whitespace-nowrap px-3 py-2 ${color}`}>
                        <time dateTime={batch.expiryDate.slice(0, 10)}>
                          {pakistanDate(batch.expiryDate)}
                        </time>
                      </td>
                      <td className="px-3 py-2">{batch.totalBoxesAvailable}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ))}
      {(page>1||data?.hasMore)&&<div className="flex gap-4">
        <button disabled={loading||page<=1} onClick={()=>setPage(page-1)}>Previous</button>
        Page {page}
        <button disabled={loading||!data?.hasMore} onClick={()=>setPage(page+1)}>Next</button>
      </div>}
    </section>
  );
}
