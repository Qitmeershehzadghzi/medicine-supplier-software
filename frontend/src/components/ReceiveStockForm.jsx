import { followWorkspaceLink } from '../useWorkspaceLocation.js';
import { useState } from 'react';
import { Link2, PackagePlus, Plus, Trash2 } from 'lucide-react';
import api from '../api/client';
import { Button, Input, SearchSelect, Select } from './ui';
import { workspacePaths } from '../workspaceRoutes.js';

let nextLineId = 0;
const medicineDefaults = medicine => ({
  medicineId: medicine?._id || '', rate: medicine?.pricing?.costPerBox ?? '',
  discount: medicine?.pricing?.defaultTradeDiscount || '', updatePrices: false,
  tradePrice: medicine?.pricing?.tpPerBox ?? '', retailPrice: medicine?.pricing?.mrpPerBox ?? ''
});
const blankLine = medicine => ({
  id: ++nextLineId, batchNumber: '', expiryDate: '', boxes: '', bonus: '', cashDiscount: '',
  ...medicineDefaults(medicine)
});
const money = value => 'Rs ' + Number(value).toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function ReceiveStockForm({ companies, medicines, initialMedicine, canManageCatalog, onSaved }) {
  const [companyId, setCompanyId] = useState(initialMedicine?.company?._id || initialMedicine?.company || '');
  const [lines, setLines] = useState(() => [blankLine(initialMedicine)]);
  const [payment, setPayment] = useState('credit');
  const [paid, setPaid] = useState('');
  const [reference, setReference] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(null);
  const companyOptions = companies.filter(company => company.isActive !== false).map(company => ({
    id: company._id, label: company.name, searchText: company.code
  }));
  const companyMedicines = medicines.filter(medicine => medicine.isActive !== false && (medicine.company?._id || medicine.company) === companyId);
  const medicineOptions = companyMedicines.map(medicine => ({
    id: medicine._id, label: [medicine.brandName, medicine.strength].filter(Boolean).join(' '), searchText: medicine.genericFormula
  }));

  function change(id, fields) {
    setLines(current => current.map(line => line.id === id ? { ...line, ...fields } : line));
  }

  const total = lines.reduce((amount, line) => {
    const net = Number(line.boxes) * Number(line.rate) * (1 - Number(line.discount) / 100) * (1 - Number(line.cashDiscount) / 100);
    return amount + Math.round(net * 100) / 100;
  }, 0);

  async function receive(event) {
    event.preventDefault();
    if (saving) return;
    setError('');
    setSaved(null);
    if (!companyId || lines.some(line => !line.medicineId || !line.batchNumber.trim())) {
      setError('Choose the supplier and medicine, then enter the batch number for each line.');
      return;
    }
    setSaving(true);
    try {
      const { data } = await api.post('/purchases', {
        companyId, paymentMode: payment, paidAmount: payment === 'cash' ? 0 : Number(paid),
        ...(reference.trim() ? { billNumber: reference.trim() } : {}),
        items: lines.map(line => ({
          medicineId: line.medicineId, batchNumber: line.batchNumber.trim(), expiryDate: line.expiryDate,
          packagingBought: { boxes: Number(line.boxes), cartons: 0 }, costPriceBox: Number(line.rate),
          bonusBoxes: Number(line.bonus), tradeDiscountPercent: Number(line.discount), cashDiscountPercent: Number(line.cashDiscount),
          ...(line.updatePrices && {
            updateCatalogPrices: true,
            ...(line.tradePrice !== '' && { tpPriceBox: Number(line.tradePrice) }),
            ...(line.retailPrice !== '' && { mrpPriceBox: Number(line.retailPrice) })
          })
        }))
      });
      const bill = data.data;
      setSaved({ number: bill.billNumber, boxes: bill.items.reduce((sum, item) => sum + item.totalBoxes + item.bonusBoxes, 0) });
      if (initialMedicine) {
        const item = bill.items[0];
        const pricing = lines[0].updatePrices
          ? { ...initialMedicine.pricing, costPerBox: item.costPriceBox, tpPerBox: item.tpPriceBox, mrpPerBox: item.mrpPriceBox }
          : initialMedicine.pricing;
        setLines([blankLine({ ...initialMedicine, pricing })]);
      } else setLines([blankLine()]);
      setPaid('');
      setReference('');
      onSaved?.();
    } catch (err) {
      setError(err.response?.data?.message || 'Stock could not be saved. Check the connection and try again.');
    } finally { setSaving(false); }
  }

  return (
    <form className="stock-entry" onSubmit={receive}>
      {saved && <p role="status" className="rounded-xl bg-[var(--success-soft)] p-3 text-[var(--success-text)]">
        <strong>{saved.boxes} boxes added to stock.</strong> Purchase {saved.number} saved.
        {canManageCatalog && <> <a className="font-semibold underline" onClick={followWorkspaceLink} href={workspacePaths.inventory}>View company stock</a></>}
      </p>}
      <fieldset disabled={saving} className="min-w-0 space-y-5">
        {initialMedicine ? <section className="entry-panel flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold">Add stock for {[initialMedicine.brandName, initialMedicine.strength].filter(Boolean).join(' ')}</h3>
            <p className="text-sm text-[var(--text-secondary)]">{initialMedicine.company?.name || companyOptions.find(option => option.id === companyId)?.label}</p>
          </div>
          <a className="stock-batch-link" onClick={followWorkspaceLink} href={workspacePaths.inventory}>Back to company stock</a>
        </section> : <section className="entry-panel">
          <h3 className="billing-step"><span>1</span> Choose the supplier</h3>
          <SearchSelect label="Supplier" value={companyId} items={companyOptions} placeholder="Search company name"
            onChange={id => { if (id !== companyId) { setCompanyId(id); setLines([blankLine()]); } }} />
          {!companyOptions.length && <p className="entry-help">
            {canManageCatalog ? <a onClick={followWorkspaceLink} href={workspacePaths.master_company}>Add a company first</a> : 'Ask the owner to add your supplier.'}
          </p>}
        </section>}
        {companyId && <section className="entry-panel">
          <h3 className="billing-step"><span>2</span> Enter the delivered stock</h3>
          {!medicineOptions.length ? <p className="entry-help">
            {canManageCatalog ? <a onClick={followWorkspaceLink} href={workspacePaths.master_medicine}>Add this supplier’s medicines first</a> : 'Ask the owner to add medicines for this supplier.'}
          </p> : <>
            <div className="grid gap-3">
              {lines.map((line, index) => (
                <div className="stock-line" key={line.id}>
                  <div className="flex items-center justify-between gap-2">
                    {!initialMedicine && <h4 className="font-bold">Medicine {index + 1}</h4>}
                    {lines.length > 1 && <Button variant="ghost" size="sm" icon={Trash2} onClick={() => setLines(current => current.filter(item => item.id !== line.id))}>Remove</Button>}
                  </div>
                  {!initialMedicine && <SearchSelect label="Medicine" value={line.medicineId} items={medicineOptions} placeholder="Search name or strength"
                    onChange={medicineId => {
                      const product = companyMedicines.find(item => item._id === medicineId);
                      change(line.id, medicineDefaults(product));
                    }} />}
                  <div className="grid min-w-0 gap-3 min-[390px]:grid-cols-2 xl:grid-cols-4">
                    <Input label="Batch number" value={line.batchNumber} onChange={e => change(line.id, { batchNumber: e.target.value })} required />
                    <Input label="Expiry date" type="date" value={line.expiryDate} onChange={e => change(line.id, { expiryDate: e.target.value })} required />
                    <Input label="Boxes received" type="number" inputMode="numeric" min="1" step="1" value={line.boxes} onChange={e => change(line.id, { boxes: e.target.value })} required />
                    <Input label="Cost per box (Rs)" type="number" inputMode="decimal" min="0" step=".01" value={line.rate} onChange={e => change(line.id, { rate: e.target.value })} required />
                  </div>
                  <details className="rounded-lg border border-[var(--border)] px-3">
                    <summary className="min-h-11 cursor-pointer py-2.5 text-sm font-semibold">Bonus boxes and discounts</summary>
                    <div className="grid gap-3 pb-3 sm:grid-cols-3">
                      {[['bonus', 'Free boxes', undefined, '1'], ['discount', 'Trade discount (%)', '100', '.01'], ['cashDiscount', 'Cash discount (%)', '100', '.01']].map(([key, label, max, step]) =>
                        <Input key={key} label={label} type="number" min="0" max={max} step={step} value={line[key]} onChange={e => change(line.id, { [key]: e.target.value })} />)}
                    </div>
                  </details>
                  {canManageCatalog && line.medicineId && <details className="rounded-lg border border-[var(--border)] px-3">
                    <summary className="min-h-11 cursor-pointer py-2.5 text-sm font-semibold">Update default prices</summary>
                    <label className="flex min-h-11 items-center gap-2 pb-2 text-sm">
                      <input type="checkbox" checked={line.updatePrices} onChange={e => change(line.id, { updatePrices: e.target.checked })} />
                      Save the cost above and the prices below as the medicine's defaults
                    </label>
                    {line.updatePrices && <div className="grid gap-3 pb-3 sm:grid-cols-2">
                      <Input label="Selling price per box (Rs)" type="number" min="0" step=".01" value={line.tradePrice} onChange={e => change(line.id, { tradePrice: e.target.value })} />
                      <Input label="Retail price per box (Rs)" type="number" min="0" step=".01" value={line.retailPrice} onChange={e => change(line.id, { retailPrice: e.target.value })} />
                    </div>}
                  </details>}
                </div>
              ))}
            </div>
            {!initialMedicine && <Button variant="secondary" icon={Plus} className="mt-3" onClick={() => setLines(current => [...current, blankLine()])}>Add another medicine</Button>}
          </>}
        </section>}
        {companyId && medicineOptions.length > 0 && <section className="entry-panel">
          <h3 className="billing-step"><span>3</span> Save the delivery</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <Select label="How was the supplier paid?" value={payment} onChange={e => { setPayment(e.target.value); setPaid(''); }}>
              <option value="credit">On credit</option><option value="cash">Paid in full by cash</option><option value="online">Bank transfer</option><option value="cheque">Cheque</option>
            </Select>
            {payment !== 'cash' && <Input label="Amount paid now (Rs)" type="number" min="0" step=".01" max={total.toFixed(2)} value={paid} onChange={e => setPaid(e.target.value)} placeholder="0" />}
            <Input label="Supplier bill number (optional)" icon={Link2} value={reference} onChange={e => setReference(e.target.value)} />
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="tabular-nums">Purchase total <strong>{money(total)}</strong></p>
            <Button type="submit" icon={PackagePlus} disabled={saving}>{saving ? 'Saving delivery…' : 'Save and add stock'}</Button>
          </div>
          {error && <p role="alert" className="mt-3 text-sm font-semibold text-[var(--danger-text)]">{error}</p>}
        </section>}
      </fieldset>
    </form>
  );
}
