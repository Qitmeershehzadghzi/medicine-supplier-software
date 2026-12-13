import { followWorkspaceLink } from '../useWorkspaceLocation.js';
import { useEffect, useState, useMemo, useDeferredValue } from 'react';
import { Boxes, PackagePlus, RefreshCw } from 'lucide-react';
import { prepareStock, stockCsv } from '../utils/stockList.js';
import api from '../api/client';
import { Badge, Button, Card, Input, Select } from './ui';
import { workspacePaths } from '../workspaceRoutes.js';

const number = new Intl.NumberFormat('en-PK');
const money = new Intl.NumberFormat('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function StockOverview() {
  const [records, setRecords] = useState([]);
  const [company, setCompany] = useState('');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    api.get('/inventory/summary', { signal: controller.signal })
      .then(({ data }) => setRecords(data.data))
      .catch(err => {
        if (!controller.signal.aborted) setError(err.response?.data?.message || 'Could not load the stock overview. Try refreshing.');
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [refresh]);

  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(0);
  const stock = useMemo(() => prepareStock(records), [records]);
  const options = useMemo(() => [...new Map(stock.filter(i => i.company)
    .map(i => [i.company._id, i.company.name]))], [stock]);
  const search = useDeferredValue(query.trim().toLowerCase());
  const matches = useMemo(() => stock.filter(i =>
    (!company || i.company?._id === company) && i.text.includes(search)), [stock, company, search]);
  const counts = useMemo(() => ({
    all: matches.length,
    reorder: matches.filter(i => i.reorder).length,
    empty: matches.filter(i => i.empty).length,
    held: matches.filter(i => i.held).length
  }), [matches]);
  const filtered = useMemo(() => filter === 'all' ? matches : matches.filter(i => i[filter]), [matches, filter]);
  const pages = Math.ceil(filtered.length / 40);
  const current = Math.min(page, Math.max(0, pages - 1));
  function exportList() {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob(['\ufeff', stockCsv(filtered)], { type: 'text/csv;charset=utf-8' }));
    link.download = 'stock-' + filter + '.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  const companies = new Map();
  for (const item of filtered.slice(current * 40, current * 40 + 40)) {
    const key = item.company?._id || '';
    if (!companies.has(key)) companies.set(key, { name: item.company?.name || 'No company assigned', items: [], onHand: 0, sellable: 0 });
    const group = companies.get(key);
    group.items.push(item);
    group.onHand += item.onHand;
    group.sellable += item.sellable;
  }
  const groups = [...companies.entries()].sort((a, b) => a[1].name.localeCompare(b[1].name));

  return <section className="space-y-4" aria-labelledby="stock-title">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 id="stock-title" className="text-2xl font-extrabold tracking-tight sm:text-3xl">Company stock</h1>
        <p className="text-sm text-[var(--text-secondary)]">See what is on hand and what can be sold, in whole boxes.</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <a className="stock-batch-link" onClick={followWorkspaceLink} href={workspacePaths.inventory + '?view=batches'}>View batches</a>
        <Button variant="secondary" icon={RefreshCw} disabled={loading} onClick={() => setRefresh(value => value + 1)}>Refresh</Button>
      </div>
    </header>
    <Card padding="p-4" className="grid gap-3 sm:grid-cols-2">
      <Select label="Company" value={company} onChange={event => { setPage(0); setCompany(event.target.value); }}>
        <option value="">All companies</option>
        {options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </Select>
      <Input label="Find a medicine" type="search" value={query} onChange={event => { setPage(0); setQuery(event.target.value); }} placeholder="Name, formula or rack" />
    </Card>
    {!loading && !error && <>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4" role="group" aria-label="Filter stock">
        {Object.entries({all:'All medicines', reorder:'Reorder', empty:'Out of stock', held:'Unsellable stock'}).map(([key,label]) =>
          <button key={key} type="button" aria-pressed={filter === key}
            onClick={() => { setFilter(key); setPage(0); }}
            className="rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-3 text-left aria-pressed:border-[var(--primary)] aria-pressed:bg-[var(--primary-soft)]">
            <span className="block text-sm font-semibold">{label}</span>
            <strong className="text-2xl tabular-nums">{number.format(counts[key])}</strong>
          </button>)}
      </div>
      {filter === 'reorder' && <p className="text-sm">Active medicines at or below their reorder level. The gap shows boxes needed to reach that level. Check pending orders before purchasing.</p>}
      {filter === 'held' && <p className="text-sm">Some boxes cannot be sold. Check batch expiry, damage and medicine status.</p>}
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" disabled={!filtered.length || search !== query.trim().toLowerCase()} onClick={exportList}>Export CSV</Button>
        {pages > 1 && <>
          <span className="ml-auto text-sm" aria-live="polite">{current+1} / {pages}</span>
          <Button variant="secondary" disabled={!current} onClick={() => setPage(current-1)}>Previous</Button>
          <Button variant="secondary" disabled={current+1 >= pages} onClick={() => setPage(current+1)}>Next</Button>
        </>}
      </div>
    </>}
    {error && <p role="alert" className="rounded-xl bg-[var(--danger-soft)] p-3 text-[var(--danger-text)]">{error}</p>}
    {loading && <p role="status">Loading current stock…</p>}
    {!loading && !error && !groups.length && <Card><p>{records.length ? 'No medicines match these filters.' : 'No medicines have been added yet.'}</p>
      {!records.length && <a className="stock-batch-link mt-2" onClick={followWorkspaceLink} href={workspacePaths.master_medicine}>Open Medicines</a>}
    </Card>}
    {!loading && !error && groups.map(([id, group]) => <Card key={id} padding="p-0" className="min-w-0">
      <div className="flex flex-wrap items-center gap-3 border-b border-[var(--border)] p-4">
        <span className="task-icon task-icon--mint"><Boxes size={21} aria-hidden="true" /></span>
        <div className="min-w-0 flex-1">
          <h2 className="break-words text-lg font-bold">{group.name}</h2>
          <p className="text-sm text-[var(--text-secondary)]">{number.format(group.items.length)} on this page</p>
        </div>
        <div className="text-sm font-semibold tabular-nums"><span>{number.format(group.onHand)} on hand</span><span className="mx-2" aria-hidden="true">·</span><span>{number.format(group.sellable)} sellable</span></div>
      </div>
      <ul className="divide-y divide-[var(--border)]">
        {group.items.map(item => <li className="stock-overview-item" key={item._id}>
          <div className="min-w-0">
            <strong className="break-words">{[item.brandName, item.strength].filter(Boolean).join(' ')}</strong>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <span className="break-words text-sm text-[var(--text-secondary)]">{item.genericFormula}</span>
              {item.storageLocation && <span className="text-sm break-all">{item.storageLocation}</span>}
              {item.reorder && <Badge tone="warning">Level {item.reorderLevelBoxes} · Gap {item.deficit}</Badge>}
              {item.held && <Badge tone="neutral">{item.onHand - item.sellable} unsellable</Badge>}
              {item.isActive === false ? <Badge tone="neutral">Archived</Badge>
                : item.onHand === 0 ? <Badge tone="danger">Out of stock</Badge>
                  : item.sellable === 0 ? <Badge tone="warning">Unavailable for sale</Badge> : null}
            </div>
          </div>
          <div className="stock-overview-figures">
            <div><span>On hand</span><strong>{number.format(item.onHand)}</strong></div>
            <div><span>Sellable</span><strong>{number.format(item.sellable)}</strong></div>
            <div><span>Selling price / box</span><strong>Rs {money.format(item.pricing?.tpPerBox ?? 0)}</strong></div>
          </div>
          {item.isActive && item.company?.isActive && <a onClick={followWorkspaceLink} href={workspacePaths.purchases + '?medicine=' + encodeURIComponent(item._id)} className="stock-add-link"
            aria-label={'Add stock for ' + [item.brandName, item.strength].filter(Boolean).join(' ')}>
            <PackagePlus size={17} aria-hidden="true" /> Add stock
          </a>}
        </li>)}
      </ul>
    </Card>)}
  </section>;
}
