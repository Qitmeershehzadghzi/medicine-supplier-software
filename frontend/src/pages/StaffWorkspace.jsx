import WorkspaceLayout from '../components/WorkspaceLayout';
import { ArrowRight, LayoutDashboard, Receipt, FileText, ShoppingBag, CreditCard } from 'lucide-react';
import { lazy, Suspense, useEffect, useState } from 'react';
import api from '../api/client';
import { navigateWorkspace } from '../useWorkspaceLocation.js';
import { workspacePaths } from '../workspaceRoutes.js';

const home = { key: 'overview', label: 'Home', icon: LayoutDashboard };
const Operations = lazy(() => import('../components/Operations'));
const FastBillingTerminal = lazy(() => import('./FastBillingTerminal'));
const catalogByScreen = { sales: ['customers'], purchases: ['companies', 'medicines'], payments: ['customers', 'companies'] };

function Collections() {
  const [records, setRecords] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api.get('/sales/my-collections').then(({ data }) => setRecords(data.data))
      .catch(() => setError('Could not load your collections.'));
  }, []);
  if (error) return <p role="alert">{error}</p>;
  if (!records) return <p role="status">Loading collections...</p>;
  return <section className="space-y-3 rounded-xl bg-[var(--bg-surface)] p-5">
    <h2 className="font-bold">My collections</h2>
    {!records.length && <p>No collections recorded by this account.</p>}
    <ul className="divide-y divide-[var(--border)]">{records.map(record => (
      <li key={record._id} className="flex flex-wrap justify-between gap-3 py-3">
        <span>{record.customer?.storeName} · {record.referenceNo}</span>
        <span className="tabular-nums">Rs {record.credit.toLocaleString('en-PK')}</span>
      </li>
    ))}</ul>
  </section>;
}

function Payments({ customers, companies, onSaved }) {
  const [type, setType] = useState('customer');
  const [party, setParty] = useState('');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('cash');
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  const parties = type === 'customer' ? customers : companies;
  const field = 'rounded-lg border border-[var(--border-strong)] bg-[var(--bg-app)] p-2';

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setFeedback('');
    try {
      await api.post(`/ledgers/${type}-payment`, { [type + 'Id']: party, amount: Number(amount), paymentMethod: method });
      setAmount('');
      setFeedback('Payment recorded.');
      onSaved();
    } catch (err) {
      setFeedback(err.response?.data?.message || 'Payment failed.');
    } finally { setBusy(false); }
  }

  return <form onSubmit={submit} className="grid gap-4 rounded-xl bg-[var(--bg-surface)] p-5 sm:grid-cols-2">
    <label className="grid">Payment type<select value={type} className={field} onChange={event => { setType(event.target.value); setParty(''); }}>
      <option value="customer">Receive from medical store</option><option value="company">Pay a company</option>
    </select></label>
    <label className="grid">{type === 'customer' ? 'Medical store' : 'Company'}<select required value={party} className={field} onChange={event => setParty(event.target.value)}>
      <option value="">Select</option>{parties.map(item => <option value={item._id} key={item._id}>{item.storeName || item.name}</option>)}
    </select></label>
    <label className="grid">Amount (Rs)<input required type="number" min="0.01" step="0.01" value={amount} className={field} onChange={event => setAmount(event.target.value)} /></label>
    <label className="grid">Method<select value={method} className={field} onChange={event => setMethod(event.target.value)}>
      <option value="cash">Cash</option><option value="bank_transfer">Bank transfer</option>
    </select></label>
    <button disabled={busy} className="rounded-lg bg-[var(--btn-primary)] p-2">Record payment</button>
    {feedback && <p role="status">{feedback}</p>}
  </form>;
}

export default function StaffWorkspace({ headerNavigation, role, tab, query }) {
  const salesman = role === 'salesman';
  const storeId = query.get('store') || '';
  const [catalog, setCatalog] = useState({ customers: [], companies: [], medicines: [] });
  const [error, setError] = useState('');

  async function loadCatalog(signal) {
    try {
      const resources = catalogByScreen[tab] || [];
      const results = await Promise.all(resources.map(async name => [name, (await api.get('/' + name, { signal })).data.data]));
      if (!signal?.aborted) {
        setCatalog(previous => ({ ...previous, ...Object.fromEntries(results) }));
        setError('');
      }
    } catch { if (!signal?.aborted) setError('Could not load the sales and purchase catalog.'); }
  }

  useEffect(() => {
    if (salesman) return;
    const controller = new AbortController();
    loadCatalog(controller.signal);
    return () => controller.abort();
  }, [salesman, tab]);

  const sections = salesman
    ? [
        { key: 'sales', label: 'My Sales', icon: FileText },
        { key: 'collections', label: 'My Collections', icon: CreditCard },
      ]
    : [
        { key: 'billing', label: 'New Invoice', shortcut: 'F2', icon: Receipt },
        { key: 'sales', label: 'Sales & Invoices', icon: FileText },
        { key: 'purchases', label: 'Receive stock', shortcut: 'F3', icon: ShoppingBag },
        { key: 'payments', label: 'Receive Payment', shortcut: 'F4', icon: CreditCard },
      ];
  const select = key => navigateWorkspace(workspacePaths[key]);
  return <WorkspaceLayout headerNavigation={headerNavigation} primaryNav={sections} active={tab} onSelect={select} homeItem={home}>
    {error && <p role="alert">{error}</p>}
    {tab === 'overview' && <section className="space-y-4">
      <h1 className="text-3xl font-extrabold tracking-tight">Your workspace</h1>
      <div className="home-task-grid">{sections.map(({ key, label, icon: Icon }) => (
        <button key={key} type="button" className="home-task" onClick={() => select(key)}>
          <span className="task-icon task-icon--mint"><Icon size={22} aria-hidden="true" /></span>
          <span className="home-task-copy"><strong>{label}</strong></span>
          <ArrowRight size={17} aria-hidden="true" />
        </button>
      ))}</div>
    </section>}
    <Suspense fallback={<p role="status" className="p-4 text-[var(--text-secondary)]">Loading screen…</p>}>
      {tab === 'billing' && <FastBillingTerminal key={storeId} initialStoreId={storeId} />}
      {['sales', 'purchases'].includes(tab) && <Operations key={tab} mode={tab} {...catalog} onSaved={loadCatalog} readOnly={salesman} />}
    </Suspense>
    {tab === 'payments' && <Payments {...catalog} onSaved={loadCatalog} />}
    {tab === 'collections' && <Collections />}
  </WorkspaceLayout>;
}
