import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Plus,
  Printer,
  Receipt,
  Trash2,
} from 'lucide-react';
import api from '../api/client';
import InvoicePrintModal from '../components/InvoicePrintModal';
import {
  Avatar,
  Badge,
  Button,
  Card,
  Input,
  Modal,
  SearchSelect,
  Select,
  Toast,
} from '../components/ui';

const LS_RECENT_STORES = 'pharmadistro_recent_stores';
const LS_RECENT_MEDS = 'pharmadistro_recent_meds';
const LS_LAST_RATES = 'pharmadistro_last_rates';

const readJson = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

const writeJson = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore
  }
};

const pushRecent = (key, id, limit = 8) => {
  if (!id) return;
  const list = readJson(key, []).filter((x) => x !== id);
  list.unshift(id);
  writeJson(key, list.slice(0, limit));
};

const money = (v) =>
  `Rs ${Number(v || 0).toLocaleString('en-PK', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export default function FastBillingTerminal({ onBack, onSaved, canAddStore = false, initialStoreId = '' }) {
  const [customers, setCustomers] = useState([]);
  const [medicines, setMedicines] = useState([]);
  const [recentStoreIds, setRecentStoreIds] = useState(() => readJson(LS_RECENT_STORES, []));
  const [recentMedIds, setRecentMedIds] = useState(() => readJson(LS_RECENT_MEDS, []));

  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState(null);

  // Active medicine entry line
  const [selectedMedicineId, setSelectedMedicineId] = useState('');
  const [selectedMedicine, setSelectedMedicine] = useState(null);
  const [availableBatches, setAvailableBatches] = useState(null);
  const [checkingBatches, setCheckingBatches] = useState(false);
  const [batchLookup, setBatchLookup] = useState(0);
  const [batchError, setBatchError] = useState(false);
  const [selectedBatchId, setSelectedBatchId] = useState('');
  const [boxQty, setBoxQty] = useState('');
  const [bonusBoxes, setBonusBoxes] = useState('');
  const [tpPrice, setTpPrice] = useState('');
  const [discountPercent, setDiscountPercent] = useState('0');
  const [showLineMore, setShowLineMore] = useState(false);

  // Cart & checkout
  const [cartItems, setCartItems] = useState([]);
  const [paymentMode, setPaymentMode] = useState('credit');
  const [paidAmount, setPaidAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [showCheckoutMore, setShowCheckoutMore] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState(null);
  const [printedInvoice, setPrintedInvoice] = useState(null);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);

  // Quick Add Store Modal
  const [showQuickStoreModal, setShowQuickStoreModal] = useState(false);
  const [newStoreName, setNewStoreName] = useState('');
  const [newOwnerName, setNewOwnerName] = useState('');
  const [newStorePhone, setNewStorePhone] = useState('');
  const [newStoreAddress, setNewStoreAddress] = useState('');
  const [newStoreRoute, setNewStoreRoute] = useState('Saddar');
  const [newStoreLimit, setNewStoreLimit] = useState('100000');

  const storeLookup=useRef(null);
  useEffect(()=>()=>storeLookup.current?.abort(),[]);
  const storeInputRef = useRef(null);
  const medSearchRef = useRef(null);
  const qtyInputRef = useRef(null);

  const todayDisplay = useMemo(
    () =>
      new Date().toLocaleDateString('en-PK', {
        timeZone: 'Asia/Karachi',
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }),
    []
  );

  // Load initial stores and medicines
  useEffect(() => {
    const controller = new AbortController();
    async function loadData() {
      const { signal } = controller;
      await Promise.all([
        api.get('/customers', { signal }).then(({ data }) => {
          if (signal.aborted) return;
          const list = data.data || [];
          setCustomers(list);
          if (list.some(customer => customer._id === initialStoreId)) selectStore(initialStoreId, list, false);
        }),
        api.get('/medicines', { signal }).then(({ data }) => { if (!signal.aborted) setMedicines(data.data || []); })
      ]).catch(() => {
        if (!signal.aborted) setError('Could not load all billing data. Reopen billing to retry.');
      });
    }
    loadData();
    return () => {
      controller.abort();
    };
  }, [initialStoreId]);

  useEffect(() => {
    if (!selectedMedicineId || !batchLookup) return;
    const controller = new AbortController();
    setCheckingBatches(true);
    setBatchError(false);
    api.get('/medicines/' + selectedMedicineId + '/batches', { signal: controller.signal })
      .then(({ data }) => { if (!controller.signal.aborted) setAvailableBatches(data.data || []); })
      .catch(() => { if (!controller.signal.aborted) setBatchError(true); })
      .finally(() => { if (!controller.signal.aborted) setCheckingBatches(false); });
    return () => controller.abort();
  }, [selectedMedicineId, batchLookup]);

  const selectStore = async (id, list = customers, focusMed = true) => {
    setSelectedCustomerId(id);
    pushRecent(LS_RECENT_STORES, id);
    setRecentStoreIds(readJson(LS_RECENT_STORES, []));

    const fallback = list.find((c) => c._id === id) || null;
    setSelectedCustomer(fallback);
    if (focusMed) setTimeout(() => medSearchRef.current?.focus(), 40);

    try {
      storeLookup.current?.abort();
      storeLookup.current=new AbortController();
      const res = await api.get(`/customers/${id}`, { signal:storeLookup.current.signal, params: { view: 'billing' } });
      if (res.data?.success) setSelectedCustomer(current => current?._id === id ? res.data.data : current);
    } catch {
      // keep fallback
    }

  };

  const handleSelectMedicine = (medId) => {
    const med = medicines.find((m) => m._id === medId);
    if (!med || selectedMedicineId === medId) return;

    setSelectedMedicineId(medId);
    setCheckingBatches(false);
    setBatchLookup(0);
    setBatchError(false);
    setSelectedMedicine(med);
    setSelectedBatchId('');
    setAvailableBatches(null);
    setBoxQty('');
    setBonusBoxes('');
    setError('');

    // Smart default: remember last rate & discount for this store + medicine
    const lastRates = readJson(LS_LAST_RATES, {});
    const catalogRate = med.pricing?.tpPerBox ?? 0;
    const priorRate = lastRates[`${selectedCustomerId}:${medId}`];
    const remembered = priorRate?.catalogRate === catalogRate ? priorRate : undefined;
    const defaultTp = remembered?.tp ?? catalogRate;
    const defaultDisc = remembered?.discount ?? med.pricing?.defaultTradeDiscount ?? 0;

    setTpPrice(String(defaultTp));
    setDiscountPercent(String(defaultDisc));

    pushRecent(LS_RECENT_MEDS, medId);
    setRecentMedIds(readJson(LS_RECENT_MEDS, []));

    // Focus quantity immediately so operator can type Qty + Enter
    setTimeout(() => qtyInputRef.current?.focus(), 30);

  };

  const handleAddToCart = () => {
    if (!selectedMedicine) {
      setError('Pick a medicine first, then enter the quantity.');
      medSearchRef.current?.focus();
      return;
    }
    const qty = Number(boxQty);
    if (!Number.isSafeInteger(qty) || qty < 1) {
      setError('Enter a whole number of boxes (at least 1).');
      qtyInputRef.current?.focus();
      return;
    }

    const rate = Number(tpPrice) || 0;
    const disc = Number(discountPercent) || 0;
    const bonus = Number(bonusBoxes) || 0;

    const gross = qty * rate;
    const discountAmt = (gross * disc) / 100;
    const lineTotal = gross - discountAmt;

    // Remember rate & discount for this store + medicine
    if (selectedCustomerId) {
      const lastRates = readJson(LS_LAST_RATES, {});
      lastRates[`${selectedCustomerId}:${selectedMedicine._id}`] = {
      catalogRate: selectedMedicine.pricing?.tpPerBox ?? 0,
        tp: rate,
        discount: disc,
      };
      writeJson(LS_LAST_RATES, lastRates);
    }

    if (!Number.isSafeInteger(bonus) || bonus < 0 || rate < 0 || disc < 0 || disc > 100) {
      setError('Check the rate, discount and bonus boxes before adding this medicine.');
      return;
    }
    const batchObj = availableBatches?.find((b) => b._id === selectedBatchId);
    const available = batchObj?.totalBoxesAvailable ?? availableBatches?.reduce((sum, batch) => sum + batch.totalBoxesAvailable, 0);
    const alreadyAdded = cartItems.filter(item => item.medicineId === selectedMedicineId && (!batchObj || item.batchId === batchObj._id))
      .reduce((sum, item) => sum + item.boxes + item.bonusBoxes, 0);
    if (available != null && alreadyAdded + qty + bonus > available) {
      setError('Only ' + available + ' boxes are available' + (batchObj ? ' in this batch.' : ' for this medicine.') + ' Review the quantity already added.');
      return;
    }

    setCartItems((prev) => [
      ...prev,
      {
        medicineId: selectedMedicine._id,
        brandName: selectedMedicine.brandName,
        strength: selectedMedicine.strength,
        companyName: selectedMedicine.company?.name || '',
        companyLogo: selectedMedicine.company?.logo || '',
        batchId: selectedBatchId || undefined,
        batchNumber: batchObj ? batchObj.batchNumber : 'Auto (Earliest Expiry)',
        boxes: qty,
        bonusBoxes: bonus,
        tpPriceBox: rate,
        discountPercent: disc,
        lineGross: gross,
        lineDiscount: discountAmt,
        lineTotal,
      },
    ]);

    // Clear and jump right back to Medicine search for next item
    setSelectedMedicineId('');
    setSelectedMedicine(null);
    setAvailableBatches(null);
    setBatchLookup(0);
    setBatchError(false);
    setCheckingBatches(false);
    setSelectedBatchId('');
    setBoxQty('');
    setBonusBoxes('');
    setTpPrice('');
    setDiscountPercent('0');
    setError('');
    setTimeout(() => medSearchRef.current?.focus(), 20);
  };

  const handleRemoveItem = (idx) => {
    setCartItems((prev) => prev.filter((_, i) => i !== idx));
  };

  // Totals
  const cartGross = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.lineGross, 0),
    [cartItems]
  );
  const cartDiscount = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.lineDiscount, 0),
    [cartItems]
  );
  const cartNet = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.lineTotal, 0),
    [cartItems]
  );

  const paidNow = paymentMode === 'cash' ? cartNet : Number(paidAmount) || 0;
  const balanceDue = Math.max(0, cartNet - paidNow);

  const handleSaveInvoice = async () => {
    if (saving) return;
    if (!selectedCustomerId) {
      setError('Select a medical store before saving the invoice.');
      storeInputRef.current?.focus();
      return;
    }
    if (cartItems.length === 0) {
      setError('Add at least one medicine to the invoice before saving.');
      medSearchRef.current?.focus();
      return;
    }

    setSaving(true);
    setError('');

    try {
      const payload = {
        customerId: selectedCustomerId,
        items: cartItems.map((item) => ({
          medicineId: item.medicineId,
          boxes: item.boxes,
          bonusBoxes: item.bonusBoxes,
          tpPriceBox: item.tpPriceBox,
          discountPercent: item.discountPercent,
          ...(item.batchId ? { manualBatchId: item.batchId } : {}),
        })),
        paymentMode,
        paidAmount: paymentMode === 'cash' ? 0 : paidNow,
        notes: notes.trim() || undefined,
      };

      const res = await api.post('/sales', payload);
      if (res.data?.success) {
        const savedBill = res.data.data;
        setPrintedInvoice({ ...savedBill, customer: selectedCustomer });
        setIsPrintModalOpen(true);
        setCartItems([]);
        setPaidAmount('');
        setNotes('');
        setToast({
          type: 'success',
          message: `Invoice ${savedBill.invoiceNumber} saved (${money(savedBill.netAmount)}).`,
        });
        selectStore(selectedCustomerId, customers, false);
        onSaved?.();
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
          'Could not save the invoice. Check stock availability and try again.'
      );
    } finally {
      setSaving(false);
    }
  };

  // Screen-level keyboard shortcuts: F9 Save, Ctrl+P Print
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.defaultPrevented || document.querySelector('dialog[open], [aria-modal="true"]')) return;
      if (e.key === 'F9') {
        e.preventDefault();
        handleSaveInvoice();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') {
        if (printedInvoice) {
          e.preventDefault();
          setIsPrintModalOpen(true);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleQuickAddStore = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/customers', {
        storeName: newStoreName,
        ownerName: newOwnerName,
        phone: newStorePhone,
        address: newStoreAddress,
        routeArea: newStoreRoute,
        creditLimit: Number(newStoreLimit) || 50000,
        creditDays: 15,
      });
      if (res.data?.success) {
        const created = res.data.data;
        const updated = [...customers, created];
        setCustomers(updated);
        setShowQuickStoreModal(false);
        setNewStoreName('');
        setNewOwnerName('');
        setNewStorePhone('');
        setNewStoreAddress('');
        setToast({ type: 'success', message: `${created.storeName} added and selected.` });
        selectStore(created._id, updated, true);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Could not add store. Check the details and retry.');
    }
  };

  const storeOptions = useMemo(
    () =>
      customers
        .filter((c) => c.isActive !== false)
        .map((c) => ({
          id: c._id,
          label: c.storeName,
          sublabel: `${c.routeArea || 'No route'}${c.phone ? ` · ${c.phone}` : ''}`,
          rightText: `Bal: Rs ${Number(c.currentBalance || 0).toLocaleString()}`,
          rightSubtext: `Limit: Rs ${Number(c.creditLimit || 0).toLocaleString()}`,
          avatarName: c.storeName,
          searchText: `${c.ownerName || ''} ${c.drugLicenseNo || ''}`,
        })),
    [customers]
  );

  const medicineOptions = useMemo(
    () =>
      medicines
        .filter((m) => m.isActive !== false)
        .map((m) => ({
          id: m._id,
    label: [m.brandName, m.strength].filter(Boolean).join(' '),
          sublabel: `${m.genericFormula || 'Medicine'} · ${m.company?.name || 'Company'}`,
          rightText: `Rs ${Number(m.pricing?.tpPerBox || 0).toFixed(2)}/box`,
          rightSubtext: `Stock: ${m.totalStockBoxes ?? 0} boxes`,
          avatarName: m.company?.name || m.brandName,
          avatarSrc: m.company?.logo || '',
          searchText: `${m.genericFormula || ''} ${m.company?.name || ''}`,
        })),
    [medicines]
  );

  const overCreditLimit =
    selectedCustomer &&
    Number(selectedCustomer.currentBalance || 0) + balanceDue >
      Number(selectedCustomer.creditLimit || 0);

  return (
    <div className="space-y-4">
      <Toast toast={toast} onClose={() => setToast(null)} />

      {/* Top Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {onBack && (
            <Button variant="secondary" size="sm" icon={ArrowLeft} shortcut="Esc" onClick={onBack}>
              Back
            </Button>
          )}
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--text-primary)] flex items-center gap-2">
              <Receipt size={20} className="text-[var(--primary)]" aria-hidden="true" />
              New Invoice
            </h1>
            <p className="text-xs text-[var(--text-muted)]">
              {todayDisplay}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {printedInvoice && (
            <Button
              variant="secondary"
              size="sm"
              icon={Printer}
              shortcut="Ctrl+P"
              onClick={() => setIsPrintModalOpen(true)}
            >
              Open last invoice
            </Button>
          )}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-4 py-3 text-sm font-medium text-[var(--danger-text)]"
        >
          <AlertTriangle size={18} className="shrink-0" aria-hidden="true" />
          <span className="flex-1">{error}</span>
          <button
            type="button"
            onClick={() => setError('')}
            className="text-xs font-bold underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="billing-grid">
        {/* Left: Store + Fast Entry + Items Table */}
        <div className="min-w-0 space-y-4">
          {/* 1. Store Selection */}
          <Card padding="p-4">
            <h2 className="billing-step"><span>1</span> Choose a store</h2>
            <div className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
              <div className="min-w-0">
                <SearchSelect
                  ref={storeInputRef}
                  label="Medical store"
                  items={storeOptions}
                  value={selectedCustomerId}
                  recentIds={recentStoreIds}
                  onChange={(id) => selectStore(id, customers, true)}
                  placeholder="Type store name or area…"
                  emptyMessage={canAddStore ? 'No matching store. Use Add new store to create one.' : 'No matching store. Ask the owner to add the store if needed.'}
                />
              </div>
              {canAddStore && <Button
                variant="secondary"
                size="md"
                icon={Plus}
                onClick={() => setShowQuickStoreModal(true)}
              >
                Add new store
              </Button>}
            </div>

            {selectedCustomer && (
              <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-[var(--border)] pt-3 text-xs">
                <Badge
                  tone={
                    Number(selectedCustomer.currentBalance || 0) >
                    Number(selectedCustomer.creditLimit || 0)
                      ? 'danger'
                      : 'neutral'
                  }
                >
                  Current Balance: {money(selectedCustomer.currentBalance)}
                </Badge>
                <Badge tone="teal">
                  Credit Limit: {money(selectedCustomer.creditLimit)} ({selectedCustomer.creditDays || 15}d)
                </Badge>
                <span className="text-[var(--text-muted)]">
                  License: {selectedCustomer.drugLicenseNo || 'Pending'}
                </span>
              </div>
            )}
          </Card>

          {/* 2. Fast Medicine Entry Bar */}
          <Card padding="p-4" className="space-y-3">
            <h2 className="billing-step"><span>2</span> Add medicines</h2>
            {!selectedCustomerId && <p className="entry-help">Choose a medical store to start adding medicines.</p>}
            <div className="billing-entry">
              <SearchSelect
                ref={medSearchRef}
                label="Medicine"
                items={medicineOptions}
                value={selectedMedicineId}
                recentIds={recentMedIds}
                disabled={!selectedCustomerId}
                onChange={handleSelectMedicine}
                placeholder="Type medicine brand or formula…"
                emptyMessage="No medicine matched your search."
              />

              <Input
                ref={qtyInputRef}
                label="Boxes"
                inputMode="numeric"
                disabled={!selectedMedicineId}
                type="number"
                min="1"
                value={boxQty}
                onChange={(e) => setBoxQty(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddToCart();
                  }
                }}
                placeholder="e.g. 5"
                className="text-center font-bold tabular-nums"
              />

              <Button
                variant="primary"
                size="md"
                icon={Plus}
                shortcut="Enter"
                disabled={!selectedMedicineId}
                onClick={handleAddToCart}
              >
                Add medicine
              </Button>
            </div>

            {selectedMedicine && (
              <div className="rounded-xl bg-[var(--bg-subtle)] px-3.5 py-2.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <Avatar
                      name={selectedMedicine.company?.name || selectedMedicine.brandName}
                      src={selectedMedicine.company?.logo}
                      size="sm"
                    />
                    <span className="font-bold text-[var(--text-primary)]">
                  {[selectedMedicine.brandName, selectedMedicine.strength].filter(Boolean).join(' ')}
                    </span>
                    <span className="text-[var(--text-muted)]">
                      {checkingBatches ? 'Checking stock...' : availableBatches ? availableBatches.reduce((sum, batch) => sum + batch.totalBoxesAvailable, 0) + ' boxes available' : 'Stock will be checked at save'}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowLineMore((v) => !v)}
                    className="inline-flex items-center gap-1 font-semibold text-[var(--primary)] hover:underline cursor-pointer"
                  >
                    {showLineMore ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                    <span>Rate, bonus and batch</span>
                  </button>
                </div>

                {showLineMore && (
                  <div className="grid grid-cols-1 gap-3 pt-1 min-[360px]:grid-cols-2">
                    <Input
                      label="Rate (Rs/box)"
                      type="number"
                      min="0"
                      step="0.01"
                      value={tpPrice}
                      onChange={(e) => setTpPrice(e.target.value)}
                    />
                    <Input
                      label="Discount %"
                      type="number"
                      min="0"
                      max="100"
                      step="0.1"
                      value={discountPercent}
                      onChange={(e) => setDiscountPercent(e.target.value)}
                    />
                    <Input
                      label="Free Bonus Boxes"
                      type="number"
                      min="0"
                      value={bonusBoxes}
                      onChange={(e) => setBonusBoxes(e.target.value)}
                      placeholder="0"
                    />
                    {availableBatches ? <Select
                      label="Batch (FEFO Auto)"
                      value={selectedBatchId}
                      onChange={(e) => setSelectedBatchId(e.target.value)}
                    >
                      <option value="">Auto (Earliest Expiry)</option>
                      {(availableBatches || []).map((b) => (
                        <option key={b._id} value={b._id}>
                          {b.batchNumber} ({b.totalBoxesAvailable} bx · Exp{' '}
                          {new Date(b.expiryDate).toLocaleDateString('en-PK')})
                        </option>
                      ))}
                    </Select> : <div className="space-y-1 self-end">
                      <Button variant="secondary" disabled={checkingBatches} onClick={() => setBatchLookup(current => current + 1)}>
                        {checkingBatches ? 'Loading batches…' : batchError ? 'Retry batch lookup' : 'Choose a specific batch'}
                      </Button>
                      {batchError && <p role="alert" className="text-sm text-[var(--danger-text)]">Could not load batches. Automatic allocation is still available.</p>}
                    </div>}
                  </div>
                )}
              </div>
            )}
          </Card>

          {/* 3. Invoice Items List */}
          <Card padding="p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                Invoice Items ({cartItems.length})
              </h2>
              {cartItems.length > 0 && (
                <span className="text-sm font-bold text-[var(--primary)] tabular-nums">
                  Subtotal: {money(cartNet)}
                </span>
              )}
            </div>

            {cartItems.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--border-strong)] py-10 px-4 text-center space-y-2">
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  No medicines added yet
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  Search for a medicine, enter the number of boxes, then choose Add medicine.
                </p>
              </div>
            ) : (
              <div className="billing-items overflow-x-auto rounded-xl border border-[var(--border)]">
                <table className="billing-items-table w-full border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[var(--border)] bg-[var(--bg-subtle)] text-xs font-bold uppercase text-[var(--text-secondary)]">
                      <th className="px-3 py-2.5 text-left">#</th>
                      <th className="px-3 py-2.5 text-left">Medicine</th>
                      <th className="px-3 py-2.5 text-right">Boxes</th>
                      <th className="px-3 py-2.5 text-right">Rate</th>
                      <th className="px-3 py-2.5 text-right">Disc</th>
                      <th className="px-3 py-2.5 text-right">Total</th>
                      <th className="px-3 py-2.5 text-center">Remove</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {cartItems.map((item, idx) => (
                      <tr key={idx} className="hover:bg-[var(--bg-subtle)]">
                        <td className="bill-index px-3 py-2.5 text-[var(--text-muted)] tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="bill-medicine px-3 py-2.5">
                          <div className="flex items-center gap-2">
                            <Avatar
                              name={item.companyName || item.brandName}
                              src={item.companyLogo}
                              size="sm"
                            />
                            <div>
                              <span className="block font-semibold text-[var(--text-primary)]">
                                {[item.brandName, item.strength].filter(Boolean).join(' ')}
                              </span>
                              <span className="block text-xs text-[var(--text-muted)]">
                                {item.batchNumber}
                                {item.bonusBoxes > 0 ? ` · +${item.bonusBoxes} free` : ''}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td data-label="Boxes" className="bill-stat px-3 py-2.5 text-right font-bold tabular-nums">
                          {item.boxes}
                        </td>
                        <td data-label="Rate" className="bill-stat px-3 py-2.5 text-right tabular-nums">
                          {money(item.tpPriceBox)}
                        </td>
                        <td data-label="Discount" className="bill-stat px-3 py-2.5 text-right text-[var(--text-muted)] tabular-nums">
                          {item.discountPercent}%
                        </td>
                        <td data-label="Total" className="bill-stat px-3 py-2.5 text-right font-bold text-[var(--text-primary)] tabular-nums">
                          {money(item.lineTotal)}
                        </td>
                        <td className="bill-remove px-3 py-2.5 text-center">
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(idx)}
                            aria-label={`Remove ${item.brandName}`}
                            className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-[var(--danger-text)] hover:bg-[var(--danger-soft)] cursor-pointer"
                          >
                            <Trash2 size={16} aria-hidden="true" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {cartItems.length > 0 && <a href="#billing-summary" className="billing-review">Review bill and payment</a>}
          </Card>
        </div>

        {/* Right: Sticky Live Totals & Save */}
        <div id="billing-summary" className="billing-summary min-w-0 space-y-4">
          <Card padding="p-4 sm:p-5" className="space-y-4">
            <h2 className="billing-step"><span>3</span> Review and save
            </h2>

            <div className="space-y-2 rounded-xl bg-[var(--bg-subtle)] p-4 text-sm">
              <div className="flex justify-between text-[var(--text-secondary)]">
                <span>Gross Total</span>
                <span className="tabular-nums">{money(cartGross)}</span>
              </div>
              <div className="flex justify-between text-[var(--text-secondary)]">
                <span>Discount</span>
                <span className="tabular-nums">- {money(cartDiscount)}</span>
              </div>
              <div className="flex justify-between border-t border-[var(--border)] pt-2.5 text-lg font-bold text-[var(--text-primary)]">
                <span>Net Bill</span>
                <span className="text-[var(--primary)] tabular-nums">{money(cartNet)}</span>
              </div>
            </div>

            <Select
              label="Payment Method"
              value={paymentMode}
              onChange={(e) => setPaymentMode(e.target.value)}
            >
              <option value="credit">Credit (Udhaar)</option>
              <option value="cash">Cash (Paid in Full)</option>
              <option value="online">Bank Transfer / Online</option>
              <option value="cheque">Cheque</option>
            </Select>

            {paymentMode !== 'cash' && (
              <Input
                label="Paid Now (Rs)"
                type="number"
                min="0"
                max={Math.round(cartNet * 100) / 100}
                step="0.01"
                value={paidAmount}
                onChange={(e) => setPaidAmount(e.target.value)}
                placeholder="0"
                className="tabular-nums"
              />
            )}

            <div className="flex items-center justify-between rounded-xl border border-[var(--border)] px-3.5 py-2.5 text-sm">
              <span className="font-medium text-[var(--text-secondary)]">Balance Due</span>
              <strong
                className={`text-base tabular-nums ${
                  balanceDue > 0 ? 'text-[var(--warning-text)]' : 'text-[var(--success-text)]'
                }`}
              >
                {money(balanceDue)}
              </strong>
            </div>

            {overCreditLimit && (
              <p className="rounded-xl border border-[var(--warning)]/40 bg-[var(--warning-soft)] px-3 py-2 text-xs font-medium text-[var(--warning-text)]">
                This bill will put {selectedCustomer.storeName} over their credit limit.
              </p>
            )}

            <div>
              <button
                type="button"
                onClick={() => setShowCheckoutMore((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                {showCheckoutMore ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                <span>More options (Invoice note)</span>
              </button>
              {showCheckoutMore && (
                <div className="mt-2">
                  <Input
                    label="Note (optional)"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Delivery instructions or remarks…"
                  />
                </div>
              )}
            </div>

            <Button
              variant="primary"
              size="lg"
              icon={CheckCircle2}
              shortcut="F9"
              disabled={saving || !selectedCustomerId || cartItems.length === 0}
              onClick={handleSaveInvoice}
              className="w-full"
            >
              {saving ? 'Saving invoice...' : 'Save invoice & open PDF'}
            </Button>
          </Card>
        </div>
      </div>

      {/* Quick Add Store Modal */}
      <Modal
        isOpen={showQuickStoreModal}
        onClose={() => setShowQuickStoreModal(false)}
        title="Add New Medical Store"
        subtitle="Register a store and select it right away for billing."
        size="sm"
      >
        <form onSubmit={handleQuickAddStore} className="space-y-3">
          <Input
            label="Store Name"
            required
            value={newStoreName}
            onChange={(e) => setNewStoreName(e.target.value)}
            placeholder="e.g. Al-Shifa Pharmacy"
          />
          <Input
            label="Phone Number"
            required
            value={newStorePhone}
            onChange={(e) => setNewStorePhone(e.target.value)}
            placeholder="0300-1234567"
          />
          <Input
            label="Route / Area"
            value={newStoreRoute}
            onChange={(e) => setNewStoreRoute(e.target.value)}
          />
          <Input
            label="Owner Name (optional)"
            value={newOwnerName}
            onChange={(e) => setNewOwnerName(e.target.value)}
          />
          <Input
            label="Address (optional)"
            value={newStoreAddress}
            onChange={(e) => setNewStoreAddress(e.target.value)}
          />
          <Input
            label="Credit Limit (Rs)"
            type="number"
            value={newStoreLimit}
            onChange={(e) => setNewStoreLimit(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setShowQuickStoreModal(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Save & Select Store
            </Button>
          </div>
        </form>
      </Modal>

      {printedInvoice && (
        <InvoicePrintModal
          key={printedInvoice._id}
          invoice={printedInvoice}
          isOpen={isPrintModalOpen}
          justSaved
          onClose={() => setIsPrintModalOpen(false)}
        />
      )}
    </div>
  );
}
