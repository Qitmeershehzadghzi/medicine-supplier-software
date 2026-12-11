import { useRef, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import api from '../api/client';
import { Button, Modal, SearchSelect } from './ui';

const field = 'min-h-11 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-app)] px-3';
const money = amount => Number(amount).toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function InvoiceEditor({ invoice, onClose, onSaved }) {
  const nextKey = useRef(0);
  const [lines, setLines] = useState(() => invoice.items.map(item => ({
    key: item._id, lineId: item._id,
    label: [item.medicineName || item.medicine?.brandName || 'Medicine', item.medicineStrength || item.medicine?.strength].filter(Boolean).join(' '),
    batch: item.batchNumber, boxes: item.quantityBoxes, bonusBoxes: item.bonusBoxes || 0,
    tpPriceBox: item.tpPriceBox, discountPercent: item.discountPercent || 0
  })));
  const [catalog, setCatalog] = useState(null);
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState(invoice.notes || '');
  const [cashChange, setCashChange] = useState('');
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const cash = invoice.paymentMode === 'cash';
  const estimatedTotal = lines.reduce((total, row) => {
    const gross = Number(row.boxes) * Number(row.tpPriceBox);
    return total + Math.round((gross - gross * Number(row.discountPercent) / 100) * 100) / 100;
  }, 0);
  const estimatedCashChange = Math.round((estimatedTotal - invoice.paidAmount) * 100) / 100;
  const update = (key, values) => setLines(current => current.map(row => row.key === key ? { ...row, ...values } : row));

  async function addLine() {
    setError(null);
    if (!catalog) {
      setLoadingCatalog(true);
      try {
        const { data } = await api.get('/medicines');
        setCatalog(data.data.map(medicine => ({
          id: medicine._id, label: medicine.brandName, sublabel: medicine.strength,
          searchText: medicine.genericFormula, rate: medicine.pricing?.tpPerBox ?? 0
        })));
      } catch {
        setError({ message: 'Could not load medicines. Try Add medicine again.' });
        return;
      } finally { setLoadingCatalog(false); }
    }
    const key = 'new-' + nextKey.current++;
    setLines(current => [...current, { key, medicineId: '', boxes: 1, bonusBoxes: 0, tpPriceBox: '', discountPercent: 0 }]);
  }

  async function save(event) {
    event.preventDefault();
    if (saving || !lines.length) return;
    if (lines.some(row => !row.lineId && !row.medicineId)) {
      setError({ message: 'Choose a medicine for each new line.' });
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const { data } = await api.patch('/sales/' + invoice._id, {
        revision: invoice.revision ?? 0, reason, notes,
        ...(cash && cashChange !== '' ? { cashChange: Number(cashChange) } : {}),
        items: lines.map(({ lineId, medicineId, boxes, bonusBoxes, tpPriceBox, discountPercent }) => ({
          ...(lineId ? { lineId } : { medicineId }), boxes: Number(boxes), bonusBoxes: Number(bonusBoxes),
          tpPriceBox: Number(tpPriceBox), discountPercent: Number(discountPercent)
        }))
      });
      onSaved({ ...data.data, customer: invoice.customer, biller: invoice.biller, deliveryBoy: invoice.deliveryBoy });
    } catch (err) {
      setError(err.response?.data || { message: 'Could not save the correction. Reopen the invoice before retrying.' });
    } finally { setSaving(false); }
  }

  return <Modal isOpen size="lg" onClose={() => { if (!saving) onClose(); }} title="Edit invoice"
    subtitle={[invoice.invoiceNumber, invoice.customer?.storeName].filter(Boolean).join(' · ')}>
    <form onSubmit={save} className="space-y-4">
      {lines.map((row, index) => <fieldset key={row.key} disabled={saving}
        className="min-w-0 space-y-3 rounded-xl border border-[var(--border)] p-3">
        <legend className="px-1 text-sm font-bold">{row.label || 'New medicine'}{row.batch && <span className="ml-2 font-normal">Batch {row.batch}</span>}</legend>
        {!row.lineId && <SearchSelect label="Medicine" items={catalog || []} value={row.medicineId}
          onChange={(id, medicine) => update(row.key, { medicineId: id, tpPriceBox: medicine.rate })} />}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ['boxes', 'Paid boxes', row.lineId ? 0 : 1, undefined, '1'],
            ['bonusBoxes', 'Bonus boxes', 0, undefined, '1'],
            ['tpPriceBox', 'Rate / box (Rs)', 0, undefined, 'any'],
            ['discountPercent', 'Discount (%)', 0, 100, 'any']
          ].map(([name, label, min, max, step]) => <label key={name} className="grid min-w-0 gap-1 text-sm font-semibold">
            {label}
            <input className={field} required type="number" min={min} max={max} step={step} value={row[name]}
              onChange={event => update(row.key, { [name]: event.target.value })} />
          </label>)}
        </div>
        <Button size="sm" variant="ghost" icon={Trash2} aria-label={`Remove line ${index + 1}`}
          onClick={() => setLines(current => current.filter(item => item.key !== row.key))}>Remove line</Button>
      </fieldset>)}
      <Button variant="secondary" icon={Plus} disabled={saving || loadingCatalog} onClick={addLine}>
        {loadingCatalog ? 'Loading medicines…' : 'Add medicine'}
      </Button>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm font-semibold">Reason for correction
          <input className={field} required maxLength={500} value={reason} onChange={event => setReason(event.target.value)} />
        </label>
        <label className="grid gap-1 text-sm font-semibold">Invoice notes
          <input className={field} maxLength={2000} value={notes} onChange={event => setNotes(event.target.value)} />
        </label>
      </div>
      <div className="space-y-2 rounded-xl bg-[var(--bg-subtle)] p-3 text-sm">
        <p>Original total Rs {money(invoice.netAmount)} · Estimated corrected total <strong>Rs {money(estimatedTotal)}</strong></p>
        {cash && <label className="grid gap-1 font-semibold">Actual additional cash or refund (Rs)
          <input className={field} type="number" step="0.01" value={cashChange}
            placeholder={estimatedCashChange ? String(estimatedCashChange) : '0.00'} onChange={event => setCashChange(event.target.value)} />
          <span className="font-normal">Enter a positive amount received or a negative amount refunded. Leave blank if the paid total stays the same.</span>
        </label>}
      </div>
      {error && <div role="alert" className="rounded-lg bg-[var(--danger-soft)] p-3 text-[var(--danger-text)]">
        <p>{error.message}</p>{error.nextStep && <p>{error.nextStep}</p>}
      </div>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" disabled={saving} onClick={onClose}>Back to preview</Button>
        <Button type="submit" disabled={saving || !lines.length || !reason.trim()}>{saving ? 'Saving…' : 'Save correction'}</Button>
      </div>
    </form>
  </Modal>;
}
