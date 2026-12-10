import { useEffect, useState } from 'react';
import { Boxes, PackagePlus, RefreshCw } from 'lucide-react';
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

  const options = [...new Map(records.filter(item => item.company).map(item => [item.company._id, item.company.name])).entries()]
    .sort((a, b) => a[1].localeCompare(b[1]));
  const search = query.trim().toLowerCase();
  const companies = new Map();
  for (const item of records) {
    if (company && item.company?._id !== company) continue;
    if (search && ![item.brandName, item.genericFormula, item.strength, item.company?.name].filter(Boolean).join(' ').toLowerCase().includes(search)) continue;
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
        <a className="stock-batch-link" href={workspacePaths.inventory + '?view=batches'}>View batches</a>
        <Button variant="secondary" icon={RefreshCw} disabled={loading} onClick={() => setRefresh(value => value + 1)}>Refresh</Button>
      </div>
    </header>
    <Card padding="p-4" className="grid gap-3 sm:grid-cols-2">
      <Select label="Company" value={company} onChange={event => setCompany(event.target.value)}>
        <option value="">All companies</option>
        {options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </Select>
      <Input label="Find a medicine" type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Name or strength" />
    </Card>
    {error && <p role="alert" className="rounded-xl bg-[var(--danger-soft)] p-3 text-[var(--danger-text)]">{error}</p>}
    {loading && <p role="status">Loading current stock…</p>}
    {!loading && !error && !groups.length && <Card><p>{records.length ? 'No medicines match these filters.' : 'No medicines have been added yet.'}</p>
      {!records.length && <a className="stock-batch-link mt-2" href={workspacePaths.master_medicine}>Open Medicines</a>}
    </Card>}
    {!loading && groups.map(([id, group]) => <Card key={id} padding="p-0" className="min-w-0">
      <div className="flex flex-wrap items-center gap-3 border-b border-[var(--border)] p-4">
        <span className="task-icon task-icon--mint"><Boxes size={21} aria-hidden="true" /></span>
        <div className="min-w-0 flex-1">
          <h2 className="break-words text-lg font-bold">{group.name}</h2>
          <p className="text-sm text-[var(--text-secondary)]">{number.format(group.items.length)} medicines shown</p>
        </div>
        <div className="text-sm font-semibold tabular-nums"><span>{number.format(group.onHand)} on hand</span><span className="mx-2" aria-hidden="true">·</span><span>{number.format(group.sellable)} sellable</span></div>
      </div>
      <ul className="divide-y divide-[var(--border)]">
        {group.items.map(item => <li className="stock-overview-item" key={item._id}>
          <div className="min-w-0">
            <strong className="break-words">{[item.brandName, item.strength].filter(Boolean).join(' ')}</strong>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <span className="break-words text-sm text-[var(--text-secondary)]">{item.genericFormula}</span>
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
          {item.isActive && item.company?.isActive && <a href={workspacePaths.purchases + '?medicine=' + encodeURIComponent(item._id)} className="stock-add-link"
            aria-label={'Add stock for ' + [item.brandName, item.strength].filter(Boolean).join(' ')}>
            <PackagePlus size={17} aria-hidden="true" /> Add stock
          </a>}
        </li>)}
      </ul>
    </Card>)}
  </section>;
}
