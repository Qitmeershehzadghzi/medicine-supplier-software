import { useCallback, useEffect, useState } from 'react';
import { DatabaseBackup } from 'lucide-react';
import api from '../api/client';

const date = value => new Date(value).toLocaleString('en-GB');
const size = value => value == null ? '-' : new Intl.NumberFormat('en-GB').format(value) + ' bytes';

export default function Backups() {
  const [status, setStatus] = useState(null);
  const [error, setError] = useState('');
  const [starting, setStarting] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/backups');
      setStatus(data.data);
      setError('');
    } catch (err) {
      setError(err.response?.data?.message || 'Could not check backup status.');
    }
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  }, [load]);

  async function start() {
    setStarting(true);
    setError('');
    try {
      await api.post('/backups');
      await load();
    } catch (err) {
      setError(err.response?.data?.message || 'Backup could not start.');
    } finally { setStarting(false); }
  }

  return (
    <section className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--bg-surface)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="flex items-center gap-2 font-semibold"><DatabaseBackup className="h-5 w-5" /> Database backup</h2>
          <p className="mt-1 text-sm text-[var(--text-primary)]">
            {status?.configured === false ? 'Backups are awaiting host setup.' :
              status?.latest ? 'Last backup ' + date(status.latest.createdAt) + ' (' + size(status.latest.sizeBytes) + ')' :
              status ? 'No backup recorded.' : 'Checking backup status...'}
          </p>
          {status?.busy && <p role="status" className="text-sm text-[var(--primary)]">Backup in progress...</p>}
          {(error || status?.error) && <p role="alert" className="text-sm text-[var(--danger-text)]">{error || status.error}</p>}
        </div>
        <button type="button" onClick={start} disabled={!status?.configured || status.busy || starting}
          className="rounded-lg bg-[var(--btn-primary)] px-4 py-2 font-medium text-white disabled:opacity-50">Backup now</button>
      </div>
      {status?.history?.length > 0 && (
        <details>
          <summary className="cursor-pointer font-medium">Backup history</summary>
          <div className="overflow-x-auto">
            <table className="mt-2 w-full text-left text-sm">
              <thead><tr>{['Finished', 'Status', 'Archive', 'Size', 'Offsite'].map(label => <th key={label} scope="col" className="p-2">{label}</th>)}</tr></thead>
              <tbody>{status.history.map((job, i) => (
                <tr key={job.startedAt + i} className="border-t border-[var(--border)]">
                  <td className="whitespace-nowrap p-2">{date(job.finishedAt)}</td>
                  <td className="p-2"><span className="capitalize">{job.state}</span>{job.error && <p>{job.error}</p>}</td>
                  <td className="p-2">{job.name || '-'}</td>
                  <td className="whitespace-nowrap p-2 tabular-nums">{size(job.sizeBytes)}</td>
                  <td className="p-2 capitalize">{job.offsite}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </details>
      )}
    </section>
  );
}
