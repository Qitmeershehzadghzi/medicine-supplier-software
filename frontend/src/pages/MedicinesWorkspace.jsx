import { useEffect, useRef, useState } from 'react';
import { Archive, ArrowLeft, Boxes, PackagePlus, Pencil, Pill, Plus, RefreshCw, RotateCcw, Search } from 'lucide-react';
import api from '../api/client';
import { Badge, Button, Card } from '../components/ui';

const categories = ['Tablets', 'Capsules', 'Syrups & Suspensions', 'Injections', 'Ointments & Creams',
  'Eye & Ear Drops', 'Drops', 'Syrups', 'Powders', 'Infusions / IV Fluids', 'Inhalers & Sprays', 'Sachets', 'Suppositories'];
const fieldStyle = 'w-full min-h-[42px] rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2';
const count = value => Number(value ?? 0).toLocaleString('en-PK');
const dateLabel = value => value ? value.slice(0, 10).split('-').reverse().join('-') : '—';
const errorMessage = (error, fallback) => error.response?.data?.message || fallback;

function Field({ label, children }) {
  return <label className="grid min-w-0 gap-1.5 text-sm font-medium">{label}{children}</label>;
}

function MedicineForm({ medicine, companies, onSave, onBack, busy }) {
  const pricing = medicine?.pricing;
  function submit(event) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    onSave({
      brandName: values.get('brandName').trim(),
      genericFormula: values.get('genericFormula').trim(),
      strength: values.get('strength').trim(),
      category: values.get('category'),
      company: values.get('company'),
      packaging: { boxesPerCarton: Number(values.get('pack')), unitLabel: medicine?.packaging?.unitLabel || 'Box' },
      pricing: {
        costPerBox: Number(values.get('cost')),
        tpPerBox: Number(values.get('tradePrice')),
        mrpPerBox: Number(values.get('mrp')),
        defaultTradeDiscount: Number(values.get('discount'))
      },
      reorderLevelBoxes: Number(values.get('reorder')),
      storageLocation: values.get('rack').trim()
    });
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <fieldset disabled={busy} className="grid min-w-0 gap-4 sm:grid-cols-2">
        <Field label="Medicine name"><input name="brandName" required defaultValue={medicine?.brandName} className={fieldStyle} /></Field>
        <Field label="Generic name"><input name="genericFormula" required defaultValue={medicine?.genericFormula} className={fieldStyle} /></Field>
        <Field label="Strength"><input name="strength" maxLength={80} placeholder="e.g. 500 mg" defaultValue={medicine?.strength} className={fieldStyle} /></Field>
        <Field label="Company">
          <select name="company" required defaultValue={medicine?.company?._id || ''} className={fieldStyle}>
            <option value="">Select a company</option>
            {medicine?.company && !companies.some(company => company._id === medicine.company._id) && (
              <option value={medicine.company._id}>{medicine.company.name}</option>
            )}
            {companies.map(company => <option value={company._id} key={company._id}>{company.name}</option>)}
          </select>
        </Field>
        <Field label="Category">
          <select name="category" defaultValue={medicine?.category || categories[0]} className={fieldStyle}>
            {categories.map(category => <option key={category}>{category}</option>)}
          </select>
        </Field>
        {[
          ['cost', 'Purchase cost per box (Rs)', pricing?.costPerBox],
          ['tradePrice', 'Selling price per box (Rs)', pricing?.tpPerBox],
          ['mrp', 'Retail price per box (Rs)', pricing?.mrpPerBox]
        ].map(([name, label, value]) => (
          <Field key={name} label={label}><input name={name} type="number" required min="0" step="0.01" defaultValue={value ?? ''} className={fieldStyle} /></Field>
        ))}
        <Field label="Boxes per carton">
          <input name="pack" type="number" required min="1" step="1" defaultValue={medicine?.packaging?.boxesPerCarton ?? 20} className={fieldStyle} />
        </Field>
        <details className="sm:col-span-2 rounded-lg border border-[var(--border)] p-3">
          <summary className="cursor-pointer text-sm font-semibold">More options</summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <Field label="Reorder at (boxes)"><input name="reorder" type="number" min="0" step="1" defaultValue={medicine?.reorderLevelBoxes ?? 20} className={fieldStyle} /></Field>
            <Field label="Trade discount (%)"><input name="discount" type="number" min="0" max="100" step="0.01" defaultValue={pricing?.defaultTradeDiscount ?? 0} className={fieldStyle} /></Field>
            <Field label="Shelf or rack"><input name="rack" defaultValue={medicine?.storageLocation ?? ''} className={fieldStyle} /></Field>
          </div>
        </details>
      </fieldset>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save medicine'}</Button>
        <Button variant="secondary" disabled={busy} onClick={onBack}>Cancel</Button>
      </div>
    </form>
  );
}

function ReceiptForm({ medicine, onSave, onBack, busy }) {
  function submit(event) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    onSave({
      companyId: medicine.company._id,
      paymentMode: values.get('paymentMode'),
      billNumber: values.get('reference').trim(),
      items: [{
        medicineId: medicine._id,
        batchNumber: values.get('batch').trim(),
        expiryDate: values.get('expiry'),
        packagingBought: { boxes: Number(values.get('boxes')), cartons: 0 },
        costPriceBox: Number(values.get('cost')),
        bonusBoxes: Number(values.get('bonus')),
        tradeDiscountPercent: Number(values.get('tradeDiscount')),
        cashDiscountPercent: Number(values.get('cashDiscount'))
      }]
    });
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="text-sm text-[var(--text-secondary)]">Supplier: {medicine.company.name}. Saving records a purchase and adds the boxes to this batch.</p>
      <fieldset disabled={busy} className="grid min-w-0 gap-4 sm:grid-cols-2">
        <Field label="Batch number"><input name="batch" required className={fieldStyle} /></Field>
        <Field label="Expiry date"><input name="expiry" type="date" required className={fieldStyle} /></Field>
        <Field label="Boxes received"><input name="boxes" type="number" min="1" step="1" required className={fieldStyle} /></Field>
        <Field label="Purchase cost per box (Rs)">
          <input name="cost" type="number" min="0" step="0.01" required defaultValue={medicine.pricing?.costPerBox} className={fieldStyle} />
        </Field>
        <Field label="Payment">
          <select name="paymentMode" className={fieldStyle}><option value="credit">On credit</option><option value="cash">Paid in cash</option></select>
        </Field>
        <Field label="Supplier bill number (optional)"><input name="reference" className={fieldStyle} /></Field>
        <details className="rounded-lg border border-[var(--border)] p-3 sm:col-span-2">
          <summary className="cursor-pointer text-sm font-semibold">Bonus and discounts</summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <Field label="Free boxes"><input name="bonus" type="number" min="0" step="1" className={fieldStyle} /></Field>
            <Field label="Trade discount (%)"><input name="tradeDiscount" type="number" min="0" max="100" step="0.01" className={fieldStyle} /></Field>
            <Field label="Cash discount (%)"><input name="cashDiscount" type="number" min="0" max="100" step="0.01" className={fieldStyle} /></Field>
          </div>
        </details>
      </fieldset>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save purchase & receive stock'}</Button>
        <Button variant="secondary" disabled={busy} onClick={onBack}>Cancel</Button>
      </div>
    </form>
  );
}

function StockDetails({ medicine }) {
  const { stock, batches } = medicine;
  const archived = medicine.isActive === false;
  const unavailable = archived ? 0 : stock.onHand - stock.sellable;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        {[['Total received', stock.received], [archived ? 'On hand' : 'Available to sell', archived ? stock.onHand : stock.sellable]].map(([label, amount]) => (
          <div key={label} className="rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] p-3.5">
            <div className="text-sm text-[var(--text-secondary)]">{label}</div>
            <strong className="text-xl tabular-nums">{count(amount)} <span className="text-sm font-medium">boxes</span></strong>
          </div>
        ))}
      </div>
      {unavailable > 0 && <p className="text-sm text-[var(--warning-text)]">{count(unavailable)} boxes on hand are expired or quarantined.</p>}
      {!batches.length ? <p className="text-sm text-[var(--text-secondary)]">No stock received for this medicine yet.</p> : (
        <div className="overflow-x-auto rounded-xl border border-[var(--border)]">
          <table className="w-full min-w-[400px] text-left text-sm">
            <thead className="bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
              <tr>{['Batch', 'Expiry', 'Received', 'On hand', 'Status'].map((label) => <th key={label} scope="col" className="px-3 py-2.5">{label}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {batches.map(batch => {
                const status = batch.isDamaged ? 'Quarantined' : Date.parse(batch.expiryDate) <= Date.now() ? 'Expired' : batch.totalBoxesAvailable > 0 ? 'Available' : 'Out of stock';
                return (
                  <tr key={batch._id} className="tabular-nums">
                    <td className="px-3 py-2.5 font-semibold">{batch.batchNumber}</td><td className="px-3 py-2.5">{dateLabel(batch.expiryDate)}</td>
                    <td className="px-3 py-2.5">{count(batch.totalBoxesInward)}</td><td className="px-3 py-2.5">{count(batch.totalBoxesAvailable)}</td>
                    <td className="px-3 py-2.5"><Badge tone={status === 'Available' ? 'ok' : status === 'Out of stock' ? 'neutral' : 'danger'}>{status}</Badge></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function MedicinesWorkspace({ companies, onChanged, onNavigate }) {
  const detailsRef = useRef(null);
  const [view, setView] = useState('active');
  const [records, setRecords] = useState(null);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(null);
  const [medicine, setMedicine] = useState(null);
  const [mode, setMode] = useState(null);
  const [revision, setRevision] = useState(0);
  const [detailLoading, setDetailLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [listError, setListError] = useState('');
  const [detailError, setDetailError] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setListError('');
    api.get('/medicines', { params: { view }, signal: controller.signal })
      .then(response => setRecords(response.data.data))
      .catch(error => { if (!controller.signal.aborted) setListError(errorMessage(error, 'Could not load medicines.')); });
    return () => controller.abort();
  }, [view, revision]);

  useEffect(() => {
    if (!selected) return undefined;
    const controller = new AbortController();
    setDetailLoading(true);
    setDetailError('');
    api.get('/medicines/' + selected + '/stock', { signal: controller.signal })
      .then(response => setMedicine(response.data.data))
      .catch(error => { if (!controller.signal.aborted) setDetailError(errorMessage(error, 'Could not load stock details.')); })
      .finally(() => { if (!controller.signal.aborted) setDetailLoading(false); });
    return () => controller.abort();
  }, [selected, revision]);

  const search = query.trim().toLowerCase();
  const filtered = records?.filter(item => [item.brandName, item.genericFormula, item.strength, item.company?.name]
    .some(value => value?.toLowerCase().includes(search)));
  const refresh = () => setRevision(value => value + 1);

  function open(id, nextMode = null) {
    if (id !== selected) setMedicine(null);
    setSelected(id);
    setMode(nextMode);
    setError('');
    setDetailError('');
    setNotice('');
    if ((id || nextMode) && window.matchMedia('(max-width: 1279px)').matches) {
      requestAnimationFrame(() => detailsRef.current?.scrollIntoView({ block: 'start' }));
    }
  }

  async function save(request, success, afterSave) {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const { data } = await request();
      afterSave?.(data.data);
      setMode(null);
      setNotice(success);
      refresh();
      onChanged?.();
    } catch (error) {
      setError(errorMessage(error, 'Could not save. Please try again.'));
    } finally { setBusy(false); }
  }

  function saveMedicine(values) {
    const editing = mode === 'edit';
    return save(() => editing ? api.put('/medicines/' + selected, values) : api.post('/medicines', values),
      editing ? 'Medicine updated.' : 'Medicine added. Use Receive stock to record its first batch.', (saved) => {
        if (view !== 'active' && !editing) { setView('active'); setRecords(null); }
        setSelected(saved._id);
      });
  }

  function changeActive() {
    const archiving = medicine.isActive !== false;
    if (archiving && !window.confirm('Archive ' + medicine.brandName + '? It will be removed from billing while its stock and invoices are kept.')) return;
    save(() => api.put('/medicines/' + selected, { isActive: !archiving }), archiving ? 'Medicine archived.' : 'Medicine restored.',
      () => { setSelected(null); setMedicine(null); });
  }

  return (
    <section aria-labelledby="medicine-title" className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="rounded-xl bg-[var(--primary-soft)] p-2.5 text-[var(--primary)]"><Pill size={21} aria-hidden="true" /></span>
          <h1 id="medicine-title" className="text-2xl font-bold tracking-tight">Medicines</h1>
        </div>
        <Button icon={Plus} disabled={busy} onClick={() => open(null, 'new')}>Add medicine</Button>
      </header>
      {notice && <p role="status" className="rounded-lg bg-[var(--success-soft)] p-3 text-sm text-[var(--success-text)]">{notice}</p>}
      {error && <p role="alert" className="rounded-lg bg-[var(--danger-soft)] p-3 text-sm text-[var(--danger-text)]">{error}</p>}

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(250px,0.75fr)_minmax(0,1.7fr)]">
        <Card padding="p-4" className="min-w-0 space-y-3">
          <div className="flex gap-2" aria-label="Medicine status">
            {['active', 'archived'].map(status => (
              <Button key={status} size="sm" variant={view === status ? 'primary' : 'ghost'} aria-pressed={view === status}
                disabled={busy} onClick={() => { if (view !== status) { setView(status); setRecords(null); open(null); } }}>
                {status === 'active' ? 'Active' : 'Archived'}
              </Button>
            ))}
          </div>
          <div className="flex min-w-0 items-center gap-2">
            <label className="relative flex-1">
              <Search size={16} aria-hidden="true" className="absolute left-3 top-3 text-[var(--text-muted)]" />
              <input type="search" aria-label="Search medicines" placeholder="Search medicines" value={query}
                onChange={event => setQuery(event.target.value)} className={fieldStyle + ' pl-9'} />
            </label>
            <button type="button" aria-label="Refresh medicines" onClick={refresh} disabled={busy}
              className="rounded-lg border border-[var(--border)] p-3 hover:bg-[var(--bg-subtle)]"><RefreshCw size={16} aria-hidden="true" /></button>
          </div>
          {listError ? <p role="alert" className="text-sm text-[var(--danger-text)]">{listError}</p> : !filtered ? (
            <p role="status" className="text-sm text-[var(--text-secondary)]">Loading medicines…</p>
          ) : !filtered.length ? <p className="text-sm text-[var(--text-secondary)]">No {view} medicines{query ? ' match your search' : ''}.</p> : (
            <ul className="max-h-[420px] space-y-1 overflow-y-auto">
              {filtered.map(item => (
                <li key={item._id}>
                  <button type="button" disabled={busy} aria-pressed={selected === item._id} onClick={() => open(item._id)}
                    className={'flex min-h-[48px] w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-left ' + (selected === item._id ? 'bg-[var(--primary-soft)]' : 'hover:bg-[var(--bg-subtle)]')}>
                    <span className="min-w-0"><strong className="block truncate text-sm">{[item.brandName, item.strength].filter(Boolean).join(' ')}</strong><span className="block truncate text-xs text-[var(--text-secondary)]">{item.company?.name || '-'}</span></span>
                    {view === 'active' && <Badge tone={item.totalStockBoxes > 0 ? 'ok' : 'neutral'}>{count(item.totalStockBoxes)} boxes</Badge>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <div ref={detailsRef} className="medicine-details min-w-0">
        <Card padding="p-4 sm:p-5" className="min-w-0 space-y-4">
          {mode === 'new' ? (
            <>
              <h2 className="text-lg font-bold">Add medicine</h2>
              {companies.length ? <MedicineForm onSave={saveMedicine} onBack={() => setMode(null)} busy={busy} /> : (
                <div className="space-y-3"><p className="text-sm text-[var(--text-secondary)]">A company is required. Add it in Companies first.</p>
                  <Button variant="secondary" onClick={() => onNavigate('master_company')}>Open Companies</Button></div>
              )}
            </>
          ) : detailError ? <p role="alert" className="text-sm text-[var(--danger-text)]">{detailError}</p>
            : selected && (detailLoading || !medicine) ? <p role="status" className="text-sm text-[var(--text-secondary)]">Loading stock details…</p>
            : !medicine ? (
              <div className="grid min-h-56 place-content-center justify-items-center gap-2 text-center text-[var(--text-secondary)]">
                <Boxes size={27} aria-hidden="true" /><p>Select a medicine to view its batches and stock.</p>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div><h2 className="text-lg font-bold">{medicine.brandName}</h2><p className="text-sm text-[var(--text-secondary)]">{medicine.genericFormula} · {medicine.company?.name || 'No company'}</p></div>
                  {mode && <Button size="sm" variant="ghost" disabled={busy} icon={ArrowLeft} onClick={() => { setMode(null); setError(''); }}>Stock details</Button>}
                </div>
                {mode === 'edit' ? <MedicineForm key={medicine._id} medicine={medicine} companies={companies} onSave={saveMedicine} onBack={() => setMode(null)} busy={busy} />
                  : mode === 'receipt' ? <ReceiptForm medicine={medicine} busy={busy} onBack={() => setMode(null)}
                    onSave={body => save(() => api.post('/purchases', body), 'Purchase saved and stock received.')} />
                  : <>
                    <StockDetails medicine={medicine} />
                    <div className="flex flex-wrap gap-2">
                      {medicine.isActive === false ? <Button disabled={busy} icon={RotateCcw} onClick={changeActive}>Restore medicine</Button> : (
                        <>
                          {companies.some(company => company._id === medicine.company?._id) && <Button disabled={busy} icon={PackagePlus} onClick={() => setMode('receipt')}>Receive stock</Button>}
                          <Button disabled={busy} variant="secondary" icon={Pencil} onClick={() => setMode('edit')}>Edit medicine</Button>
                          <Button disabled={busy} variant="ghost" icon={Archive} onClick={changeActive}>Archive medicine</Button>
                        </>
                      )}
                    </div>
                  </>}
              </>
            )}
        </Card>
        </div>
      </div>
    </section>
  );
}
