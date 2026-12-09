import { useEffect, useState } from 'react';
import api from '../api/client';

const groups = [
  { key: 'expired', label: 'Expired', color: 'text-[var(--danger-text)]' },
  { key: 'near30Days', label: 'Expiring within 30 days', color: 'text-[var(--warning-text)]' },
  { key: 'near90Days', label: 'Expiring in 31–90 days', color: 'text-[var(--primary)]' }
];

export default function ExpiryAlerts() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  async function load(signal) {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/inventory/expiry-alerts', { signal });
      setData(response.data.data);
    } catch (err) {
      if (!signal?.aborted) setError(err.response?.data?.message || 'Could not load expiry alerts.');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, []);

  return (
    <section className="space-y-5 rounded-2xl border border-[var(--border)] bg-[var(--bg-surface)] p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xl font-bold">Expiry Alerts</h2>
        <button type="button" onClick={() => load()} disabled={loading}
          className="rounded-lg border border-[var(--border-strong)] px-4 py-2 text-sm disabled:opacity-50">
          Refresh
        </button>
      </div>
      {loading && !data && <p role="status">Loading stock batches…</p>}
      {error && <p role="alert" className="text-[var(--danger-text)]">{error}</p>}
      {data && groups.map(({ key, label, color }) => (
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
                          {new Date(batch.expiryDate).toLocaleDateString('en-PK', {
                            timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric'
                          })}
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
    </section>
  );
}
