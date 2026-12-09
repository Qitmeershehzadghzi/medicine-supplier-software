import { useEffect, useState } from 'react';
import api from '../api/client';

export default function AuditLog() {
  const [page, setPage] = useState(1);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setResult(null);
    setError('');
    api.get('/audit', { params: { page }, signal: controller.signal })
      .then(({ data }) => setResult(data))
      .catch(() => { if (!controller.signal.aborted) setError('Could not load the audit log.'); });
    return () => controller.abort();
  }, [page]);

  return <section className="space-y-3 rounded-2xl bg-[var(--bg-surface)] p-5">
    <h2 className="text-xl font-bold">Audit log</h2>
    {error && <p role="alert">{error}</p>}
    {!error && !result && <p role="status">Loading audit entries...</p>}
    {result?.data.length === 0 && <p>No audit entries on this page.</p>}
    {result?.data.map(event => (
      <details key={event._id} className="rounded-lg border border-[var(--border-strong)] p-3">
        <summary className="cursor-pointer">
          <span className="capitalize">{event.action} {event.entity}</span> · {event.actor?.name || 'Former account'} · {new Date(event.createdAt).toLocaleString('en-GB')}
        </summary>
        {event.reason && <p className="mt-2">{event.reason}</p>}
        <p className="mt-2 text-sm">Record {event.entityId}</p>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          {['before', 'after'].map(key => <div key={key} className="min-w-0">
            <p className="capitalize">{key}</p>
            <pre className="max-h-64 overflow-auto rounded bg-[var(--bg-app)] p-2 text-xs">{JSON.stringify(event[key], null, 2)}</pre>
          </div>)}
        </div>
      </details>
    ))}
    <div className="flex gap-4">
      <button type="button" disabled={page <= 1} className="disabled:opacity-40" onClick={() => setPage(page - 1)}>Previous</button>
      <span>Page {page}</span>
      <button type="button" disabled={!result?.hasMore} className="disabled:opacity-40" onClick={() => setPage(page + 1)}>Next</button>
    </div>
  </section>;
}
