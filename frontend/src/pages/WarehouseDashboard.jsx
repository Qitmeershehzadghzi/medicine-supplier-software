import ExpiryAlerts from '../components/ExpiryAlerts';
import React, { useState, useEffect } from 'react';
import api from '../api/client';
import { 
  Warehouse, 
  Plus, 
  AlertCircle, 
  Clock, 
  Boxes, 
  Trash2, 
  CheckCircle2, 
  AlertTriangle,
  Building2,
  Calendar,
  Layers,
  ArrowDownLeft,
  FileSpreadsheet,
  Search,
  ClipboardList,
  Truck,
  Undo2
} from 'lucide-react';

export default function WarehouseDashboard() {
  const [activeTab, setActiveTab] = useState('inventory');
  const [batches, setBatches] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [medicines, setMedicines] = useState([]);
  const [reorderData, setReorderData] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState({ type: '', text: '' });

  const [inwardCompany, setInwardCompany] = useState('');
  const [inwardBillNo, setInwardBillNo] = useState('');
  const [inwardPaid, setInwardPaid] = useState('');
  const [inwardItems, setInwardItems] = useState([]);

  const [inwardMedId, setInwardMedId] = useState('');
  const [inwardBatchNo, setInwardBatchNo] = useState('');
  const [inwardExp, setInwardExp] = useState('');
  const [inwardCartons, setInwardCartons] = useState('');
  const [inwardBoxes, setInwardBoxes] = useState('');
  const [inwardBonusBoxes, setInwardBonusBoxes] = useState('');
  const [inwardCost, setInwardCost] = useState('');
  const [inwardTp, setInwardTp] = useState('');
  const [inwardMrp, setInwardMrp] = useState('');
  const [inwardDisc, setInwardDisc] = useState('');

  const [damageBatch, setDamageBatch] = useState(null);
  const [damageBoxes, setDamageBoxes] = useState('');
  const [damageReason, setDamageReason] = useState('Leakage / Breakage');

  // Gate Pass / Delivery Sheet states
  const [openInvoices, setOpenInvoices] = useState([]);
  const [deliverySheets, setDeliverySheets] = useState([]);
  const [gpRoute, setGpRoute] = useState('');
  const [selectedInvoiceIds, setSelectedInvoiceIds] = useState([]);

  // Expiry Claims / Purchase Return states
  const [returnClaims, setReturnClaims] = useState([]);
  const [returnCompanyId, setReturnCompanyId] = useState('');
  const [selectedClaimBatchId, setSelectedClaimBatchId] = useState('');
  const [claimQty, setClaimQty] = useState('');
  const [claimRate, setClaimRate] = useState('');
  const [claimReason, setClaimReason] = useState('expired');
  const [returnCart, setReturnCart] = useState([]);
  const [claimNotes, setClaimNotes] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    fetchData(controller.signal);
    return () => controller.abort();
  }, [activeTab]);

  useEffect(() => {
    if (activeTab === 'gatepass') {
      fetchGatepassData();
    }
  }, [activeTab]);

  useEffect(() => {
    if (activeTab === 'claims') {
      fetchReturnsData();
    }
  }, [activeTab]);

  const fetchData = async signal => {
    const scopes = {
      inventory: [['/inventory/batches', setBatches]],
      inward: [['/companies', setCompanies], ['/medicines', setMedicines]],
      reorder: [['/inventory/reorder-alerts', setReorderData]],
      claims: [['/companies', setCompanies], ['/inventory/batches', setBatches]]
    };
    const resources = scopes[activeTab] || [];
    if (!resources.length) { setLoading(false); return; }
    setLoading(true);
    try {
      await Promise.all(resources.map(async ([url, update]) => {
        const { data } = await api.get(url, { signal });
        if (!signal?.aborted && data.success) update(data.data);
      }));
    } catch (err) {
      if (!signal?.aborted) setMsg({ type: 'error', text: err.response?.data?.message || 'Could not load warehouse data.' });
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  };

  const fetchGatepassData = async () => {
    try {
      const [salesRes, sheetsRes] = await Promise.all([
        api.get('/sales', { params: { view: 'dispatch' } }),
        api.get('/delivery/sheets')
      ]);

      if (sheetsRes.data.success) setDeliverySheets(sheetsRes.data.data);

      if (salesRes.data.success) {
        // Exclude invoices already assigned to a gate pass
        const occupied = new Set();
        (sheetsRes.data.data || [])
          .forEach(s => (s.invoices || []).forEach(inv => occupied.add(String(inv.salesBill))));

        const open = (salesRes.data.data || []).filter(b =>
          (b.deliveryStatus === 'pending' || b.deliveryStatus === 'dispatched') &&
          !occupied.has(String(b._id))
        );
        setOpenInvoices(open);

        const firstRoute = open.map(b => b.customer?.routeArea).find(Boolean) || '';
        setGpRoute(prev => prev || firstRoute);
      }
    } catch (err) {
      setMsg({ type: 'error', text: err.response?.data?.message || 'Could not load gate pass data. Retry to refresh.' });
    }
  };

  const handleToggleInvoice = (invoiceId) => {
    setSelectedInvoiceIds(prev =>
      prev.includes(invoiceId) ? prev.filter(id => id !== invoiceId) : [...prev, invoiceId]
    );
  };

  const handleCreateGatePass = async () => {
    if (!gpRoute) {
      setMsg({ type: 'error', text: 'Please select the route area' });
      return;
    }
    if (selectedInvoiceIds.length === 0) {
      setMsg({ type: 'error', text: 'Please select at least one invoice to dispatch' });
      return;
    }

    try {
      const res = await api.post('/delivery/sheets', {
        routeArea: gpRoute,
        invoiceIds: selectedInvoiceIds
      });

      if (res.data.success) {
        setMsg({ type: 'success', text: `Gate Pass #${res.data.data.sheetNumber} created for ${gpRoute} route!` });
        setSelectedInvoiceIds([]);
        fetchGatepassData();
      }
    } catch (err) {
      setMsg({ type: 'error', text: err.response?.data?.message || 'Failed to create gate pass' });
    }
  };

  const fetchReturnsData = async () => {
    try {
      const res = await api.get('/returns?returnType=purchase_return');
      if (res.data.success) setReturnClaims(res.data.data);
    } catch (err) {
      setMsg({ type: 'error', text: err.response?.data?.message || 'Could not load return claims. Retry to refresh.' });
    }
  };

  const handleClaimCompanyChange = (companyId) => {
    setReturnCompanyId(companyId);
    setSelectedClaimBatchId('');
    setClaimQty('');
    setClaimRate('');
  };

  const handleSelectClaimBatch = (batchId) => {
    setSelectedClaimBatchId(batchId);
    const batch = batches.find(b => b._id === batchId);
    if (batch) {
      setClaimRate(batch.costPriceBox ?? '');
      setClaimQty('');
    }
  };

  const handleAddClaimLine = () => {
    const batch = batches.find(b => b._id === selectedClaimBatchId);
    if (!batch) {
      setMsg({ type: 'error', text: 'Please pick a batch to claim' });
      return;
    }
    const qty = Math.floor(Number(claimQty) || 0);
    const rate = Number(claimRate) || 0;
    if (qty <= 0) {
      setMsg({ type: 'error', text: 'Claim quantity must be at least 1 whole box' });
      return;
    }
    if (qty > batch.totalBoxesAvailable) {
      setMsg({ type: 'error', text: `Only ${batch.totalBoxesAvailable} boxes available in batch ${batch.batchNumber}` });
      return;
    }
    if (rate < 0) {
      setMsg({ type: 'error', text: 'Rate cannot be negative' });
      return;
    }

    setReturnCart([
      ...returnCart,
      {
        medicineId: batch.medicine?._id,
        brandName: batch.medicine?.brandName || 'Medicine',
        batchNumber: batch.batchNumber,
        expiryDate: batch.expiryDate,
        quantityBoxes: qty,
        ratePerBox: rate,
        reason: claimReason,
        lineTotal: qty * rate
      }
    ]);
    setSelectedClaimBatchId('');
    setClaimQty('');
    setMsg({ type: '', text: '' });
  };

  const handleRemoveClaimLine = (idx) => {
    setReturnCart(returnCart.filter((_, i) => i !== idx));
  };

  const handleSubmitPurchaseReturn = async () => {
    if (!returnCompanyId) {
      setMsg({ type: 'error', text: 'Please select the pharma company' });
      return;
    }
    if (returnCart.length === 0) {
      setMsg({ type: 'error', text: 'Add at least one batch/item to the claim' });
      return;
    }

    try {
      const res = await api.post('/returns/purchase-return', {
        companyId: returnCompanyId,
        items: returnCart.map(({ medicineId, batchNumber, quantityBoxes, ratePerBox, reason }) => ({
          medicineId,
          batchNumber,
          quantityBoxes,
          ratePerBox,
          reason
        })),
        remarks: claimNotes
      });

      if (res.data.success) {
        setMsg({ type: 'success', text: `Purchase expiry claim #${res.data.data.claimNumber} recorded - stock deducted & company ledger debited!` });
        setReturnCart([]);
        setClaimNotes('');
        setSelectedClaimBatchId('');
        setClaimQty('');
        fetchData();
        fetchReturnsData();
      }
    } catch (err) {
      setMsg({ type: 'error', text: err.response?.data?.message || 'Failed to record purchase return claim' });
    }
  };

  const handleAddInwardItem = () => {
    if (!inwardMedId || !inwardBatchNo || !inwardExp) {
      setMsg({ type: 'error', text: 'Please fill medicine, batch number, and expiry date' });
      return;
    }

    const med = medicines.find(m => m._id === inwardMedId);
    if (!med) return;

    const cartons = Math.floor(Number(inwardCartons) || 0);
    const boxes = Math.floor(Number(inwardBoxes) || 0);
    const pack = med.packaging || { boxesPerCarton: 10 };
    const boxesPerCarton = Number(pack.boxesPerCarton) || 10;

    const totalBoxes = (cartons * boxesPerCarton) + boxes;

    const costPerBox = Number(inwardCost) || med.pricing?.costPerBox || 0;
    const gross = totalBoxes * costPerBox;
    const disc = (gross * (Number(inwardDisc) || 0)) / 100;
    const lineTotal = gross - disc;

    setInwardItems([
      ...inwardItems,
      {
        medicineId: med._id,
        brandName: med.brandName,
        batchNumber: inwardBatchNo.toUpperCase(),
        expiryDate: inwardExp,
        packagingBought: { cartons, boxes },
        totalBoxes,
        bonusBoxes: Math.floor(Number(inwardBonusBoxes) || 0),
        costPriceBox: costPerBox,
        tpPriceBox: Number(inwardTp) || med.pricing?.tpPerBox || 0,
        mrpPriceBox: Number(inwardMrp) || med.pricing?.mrpPerBox || 0,
        tradeDiscountPercent: Number(inwardDisc) || 0,
        lineTotal
      }
    ]);

    setInwardBatchNo('');
    setInwardCartons('');
    setInwardBoxes('');
    setInwardBonusBoxes('');
    setMsg({ type: '', text: '' });
  };

  const handleSavePurchaseBill = async () => {
    if (!inwardCompany || inwardItems.length === 0) {
      setMsg({ type: 'error', text: 'Please select company and add at least one item' });
      return;
    }

    try {
      const res = await api.post('/purchases', {
        companyId: inwardCompany,
        billNumber: inwardBillNo,
        items: inwardItems,
        paidAmount: Number(inwardPaid) || 0
      });

      if (res.data.success) {
        setMsg({ type: 'success', text: `Purchase Inward Saved! Stock updated batch-wise.` });
        setInwardItems([]);
        setInwardBillNo('');
        setInwardPaid('');
        fetchData();
        setActiveTab('inventory');
      }
    } catch (err) {
      setMsg({ type: 'error', text: err.response?.data?.message || 'Failed to save inward bill' });
    }
  };

  const handleRecordDamage = async () => {
    if (!damageBatch || !damageBoxes || Number(damageBoxes) <= 0 || !Number.isInteger(Number(damageBoxes))) {
      setMsg({ type: 'error', text: 'Please enter valid damaged whole boxes' });
      return;
    }

    try {
      const res = await api.post('/inventory/adjust-damaged', {
        batchStockId: damageBatch._id,
        damagedBoxes: Number(damageBoxes),
        reason: damageReason
      });

      if (res.data.success) {
        setMsg({ type: 'success', text: res.data.message });
        setDamageBatch(null);
        setDamageBoxes('');
        fetchData();
      }
    } catch (err) {
      setMsg({ type: 'error', text: err.response?.data?.message || 'Failed to adjust damage' });
    }
  };

  const filteredBatches = batches.filter(b => 
    b.medicine?.brandName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    b.batchNumber?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    b.medicine?.genericFormula?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6">
      
      {/* Top Banner */}
      <div className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-2xl p-5 flex flex-col md:flex-row items-center justify-between gap-4 shadow-[var(--shadow-md)]">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-[var(--warning-soft)] text-[var(--warning-text)] flex items-center justify-center border border-[var(--warning)]/30">
            <Warehouse className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-[var(--text-primary)]">Warehouse & Inventory Management</h1>
            <p className="text-xs text-[var(--text-secondary)]">Stock inward, multi-batch expiry radar, FEFO engine & reorder alerts</p>
          </div>
        </div>

        <div className="flex flex-wrap gap-1 bg-[var(--bg-app)] p-1.5 rounded-xl border border-[var(--border)]">
          <button
            onClick={() => setActiveTab('inventory')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${
              activeTab === 'inventory' ? 'bg-[var(--btn-warning)] text-white shadow-md' : 'text-[var(--text-secondary)] hover:text-white'
            }`}
          >
            <Boxes className="w-3.5 h-3.5" /> All Batches
          </button>
          <button
            onClick={() => setActiveTab('inward')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${
              activeTab === 'inward' ? 'bg-[var(--btn-primary)] text-white shadow-md' : 'text-[var(--text-secondary)] hover:text-white'
            }`}
          >
            <ArrowDownLeft className="w-3.5 h-3.5" /> Stock Inward
          </button>
          <button
            onClick={() => setActiveTab('expiry')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${
              activeTab === 'expiry' ? 'bg-[var(--btn-danger)] text-white shadow-md' : 'text-[var(--text-secondary)] hover:text-white'
            }`}
          >
            <Clock className="w-3.5 h-3.5" /> Expiry Radar
          </button>
          <button
            onClick={() => setActiveTab('reorder')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${
              activeTab === 'reorder' ? 'bg-[var(--btn-primary)] text-white shadow-md' : 'text-[var(--text-secondary)] hover:text-white'
            }`}
          >
            <AlertCircle className="w-3.5 h-3.5" /> Reorder Level
          </button>
          <button
            onClick={() => setActiveTab('gatepass')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${
              activeTab === 'gatepass' ? 'bg-[var(--btn-primary)] text-white shadow-md' : 'text-[var(--text-secondary)] hover:text-white'
            }`}
          >
            <Truck className="w-3.5 h-3.5" /> Gate Pass
          </button>
          <button
            onClick={() => setActiveTab('claims')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${
              activeTab === 'claims' ? 'bg-[var(--btn-danger)] text-white shadow-md' : 'text-[var(--text-secondary)] hover:text-white'
            }`}
          >
            <Undo2 className="w-3.5 h-3.5" /> Expiry Claims
          </button>
        </div>
      </div>

      {msg.text && (
        <div className={`p-3 rounded-xl text-xs font-medium flex items-center gap-2 border ${
          msg.type === 'error' ? 'bg-[var(--danger-soft)] border-[var(--danger)]/30 text-[var(--danger-text)]' : 'bg-[var(--success-soft)] border-[var(--success)]/30 text-[var(--success-text)]'
        }`}>
          {msg.type === 'error' ? <AlertTriangle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
          {msg.text}
        </div>
      )}

      {loading && <p role="status" className="text-sm text-[var(--text-secondary)]">Loading warehouse data…</p>}
      {activeTab === 'inventory' && (
        <div className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-2xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] flex items-center gap-2">
              <Boxes className="w-4 h-4 text-[var(--warning-text)]" /> Active Multi-Batch Stocks ({filteredBatches.length})
            </h3>
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search by Medicine, Batch..."
                className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] pl-9 pr-3 py-1.5 rounded-xl text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--ring)]"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-[var(--border)] text-[var(--text-secondary)] font-semibold text-[11px]">
                  <th className="py-2.5 px-3">Medicine Name</th>
                  <th className="py-2.5 px-3">Company</th>
                  <th className="py-2.5 px-3">Batch #</th>
                  <th className="py-2.5 px-3">Expiry Date</th>
                  <th className="py-2.5 px-3 text-right">Available Boxes</th>
                  <th className="py-2.5 px-3 text-right">Cost / Box</th>
                  <th className="py-2.5 px-3 text-right">Trade Price (TP/Box)</th>
                  <th className="py-2.5 px-3 text-center">Status</th>
                  <th className="py-2.5 px-3 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)] font-mono">
                {filteredBatches.map((b) => {
                  let statusBadge = (
                    <span className="px-2 py-0.5 rounded bg-[var(--success-soft)] text-[var(--success-text)] border border-[var(--success)]/30 text-[10px]">
                      Active ({b.daysToExpiry}d)
                    </span>
                  );
                  if (b.expiryStatus === 'expired') {
                    statusBadge = (
                      <span className="px-2 py-0.5 rounded bg-[var(--danger-soft)] text-[var(--danger-text)] border border-[var(--danger)]/40 text-[10px] font-bold">
                        EXPIRED
                      </span>
                    );
                  } else if (b.expiryStatus === 'near_30_days') {
                    statusBadge = (
                      <span className="px-2 py-0.5 rounded bg-[var(--warning-soft)] text-[var(--warning-text)] border border-[var(--warning)]/40 text-[10px] font-bold">
                        Near Expiry ({b.daysToExpiry}d)
                      </span>
                    );
                  }

                  return (
                    <tr key={b._id} className="hover:bg-[var(--bg-hover)] font-sans">
                      <td className="py-3 px-3 font-semibold text-[var(--text-primary)]">
                        {b.medicine?.brandName}
                        <span className="block text-[10px] text-[var(--text-muted)] font-normal">{b.medicine?.genericFormula}</span>
                      </td>
                      <td className="py-3 px-3 text-[var(--text-secondary)] text-xs">{b.supplierCompany?.name || b.medicine?.company?.name || 'GSK'}</td>
                      <td className="py-3 px-3 font-mono font-bold text-[var(--primary)]">{b.batchNumber}</td>
                      <td className="py-3 px-3 font-mono text-[var(--text-primary)]">{new Date(b.expiryDate).toLocaleDateString()}</td>
                      <td className="py-3 px-3 text-right font-mono font-bold text-[var(--text-primary)] text-sm">
                        {b.totalBoxesAvailable?.toLocaleString()}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-[var(--text-secondary)]">Rs. {b.costPriceBox?.toFixed(2)}</td>
                      <td className="py-3 px-3 text-right font-mono font-bold text-[var(--success-text)]">Rs. {b.tpPriceBox?.toFixed(2)}</td>
                      <td className="py-3 px-3 text-center">{statusBadge}</td>
                      <td className="py-3 px-3 text-center">
                        <button
                          onClick={() => setDamageBatch(b)}
                          className="px-2 py-1 rounded bg-[var(--bg-subtle)] hover:bg-[var(--danger-soft)] text-[var(--text-secondary)] hover:text-[var(--danger-text)] border border-[var(--border-strong)] hover:border-red-800 text-[10px] transition"
                        >
                          Damage Adj
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'inward' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-2xl p-5 space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] flex items-center gap-2">
                <ArrowDownLeft className="w-4 h-4 text-[var(--primary)]" /> Inward Stock Entry Form
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[var(--text-secondary)] mb-1">Select Pharma Company</label>
                  <select
                    value={inwardCompany}
                    onChange={(e) => setInwardCompany(e.target.value)}
                    className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-xl px-3 py-2 text-xs text-[var(--text-primary)]"
                  >
                    <option value="">-- Choose Manufacturer --</option>
                    {companies.map(c => (
                      <option key={c._id} value={c._id}>{c.name} ({c.code})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[var(--text-secondary)] mb-1">Company Bill / Invoice No</label>
                  <input
                    type="text"
                    value={inwardBillNo}
                    onChange={(e) => setInwardBillNo(e.target.value)}
                    placeholder="e.g. GSK-INV-2026-90"
                    className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-xl px-3 py-2 text-xs text-[var(--text-primary)] font-mono"
                  />
                </div>
              </div>

              <div className="bg-[var(--bg-app)] p-4 rounded-xl border border-[var(--border)] space-y-3">
                <p className="text-xs font-bold text-[var(--primary)]">Add Medicine Item & Batch</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-[var(--text-secondary)] mb-1">Medicine</label>
                    <select
                      value={inwardMedId}
                      onChange={(e) => {
                        setInwardMedId(e.target.value);
                        const m = medicines.find(med => med._id === e.target.value);
                        if (m) {
                          setInwardCost(m.pricing?.costPerBox || '');
                          setInwardTp(m.pricing?.tpPerBox || '');
                          setInwardMrp(m.pricing?.mrpPerBox || '');
                        }
                      }}
                      className="w-full bg-[var(--bg-surface)] border border-[var(--border-strong)] rounded-lg px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                    >
                      <option value="">-- Pick Medicine --</option>
                      {medicines.map(m => (
                        <option key={m._id} value={m._id}>{m.brandName}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-[var(--text-secondary)] mb-1">Batch Number</label>
                    <input
                      type="text"
                      value={inwardBatchNo}
                      onChange={(e) => setInwardBatchNo(e.target.value)}
                      placeholder="e.g. B-901"
                      className="w-full bg-[var(--bg-surface)] border border-[var(--border-strong)] rounded-lg px-2.5 py-1.5 text-xs text-[var(--text-primary)] font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-[var(--text-secondary)] mb-1">Expiry Date</label>
                    <input
                      type="date"
                      value={inwardExp}
                      onChange={(e) => setInwardExp(e.target.value)}
                      className="w-full bg-[var(--bg-surface)] border border-[var(--border-strong)] rounded-lg px-2.5 py-1.5 text-xs text-[var(--text-primary)] font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-1">
                  <div>
                    <label className="block text-[9px] font-bold text-[var(--text-secondary)] uppercase">
                      Cartons{(() => {
                        const selMed = medicines.find(m => m._id === inwardMedId);
                        return selMed ? ` (1 Ctn = ${selMed.packaging?.boxesPerCarton || 10} Box)` : '';
                      })()}
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      placeholder="0"
                      value={inwardCartons}
                      onChange={(e) => setInwardCartons(e.target.value)}
                      className="w-full bg-[var(--bg-surface)] border border-[var(--border-strong)] rounded p-1.5 text-xs font-mono text-[var(--text-primary)] text-center"
                    />
                  </div>
                  <div>
                    <label className="block text-[9px] font-bold text-[var(--text-secondary)] uppercase">Boxes</label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      placeholder="0"
                      value={inwardBoxes}
                      onChange={(e) => setInwardBoxes(e.target.value)}
                      className="w-full bg-[var(--bg-surface)] border border-[var(--border-strong)] rounded p-1.5 text-xs font-mono text-[var(--text-primary)] text-center"
                    />
                  </div>
                  <div>
                    <label className="block text-[9px] font-bold text-[var(--success-text)] uppercase">Scheme Free Boxes</label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      placeholder="0"
                      value={inwardBonusBoxes}
                      onChange={(e) => setInwardBonusBoxes(e.target.value)}
                      className="w-full bg-[var(--bg-surface)] border border-[var(--success)]/40 rounded p-1.5 text-xs font-mono text-[var(--success-text)] text-center"
                    />
                  </div>
                </div>
                <p className="text-[10px] text-[var(--text-muted)]">Whole boxes only — cartons are converted to boxes automatically (strips / loose pieces not traded).</p>

                <div className="grid grid-cols-4 gap-2 pt-1 items-end">
                  <div>
                    <label className="block text-[9px] font-bold text-[var(--text-secondary)] uppercase">Cost (Rs/box)</label>
                    <input
                      type="number"
                      value={inwardCost}
                      onChange={(e) => setInwardCost(e.target.value)}
                      className="w-full bg-[var(--bg-surface)] border border-[var(--border-strong)] rounded p-1.5 text-xs font-mono text-[var(--text-primary)] text-right"
                    />
                  </div>
                  <div>
                    <label className="block text-[9px] font-bold text-[var(--text-secondary)] uppercase">TP (Rs/box)</label>
                    <input
                      type="number"
                      value={inwardTp}
                      onChange={(e) => setInwardTp(e.target.value)}
                      className="w-full bg-[var(--bg-surface)] border border-[var(--border-strong)] rounded p-1.5 text-xs font-mono text-[var(--text-primary)] text-right"
                    />
                  </div>
                  <div>
                    <label className="block text-[9px] font-bold text-[var(--text-secondary)] uppercase">Disc %</label>
                    <input
                      type="number"
                      value={inwardDisc}
                      onChange={(e) => setInwardDisc(e.target.value)}
                      className="w-full bg-[var(--bg-surface)] border border-[var(--border-strong)] rounded p-1.5 text-xs font-mono text-[var(--text-primary)] text-right"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleAddInwardItem}
                    className="py-1.5 bg-[var(--btn-primary)] hover:bg-[var(--btn-primary-hover)] text-[var(--text-primary)] font-bold rounded text-xs flex items-center justify-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Inward
                  </button>
                </div>
              </div>

            </div>

            <div className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-2xl p-5 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Inward Stock Items ({inwardItems.length})
              </h4>
              {inwardItems.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)] text-center py-6">No inward items added yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left font-mono">
                    <thead>
                      <tr className="text-[var(--text-secondary)] border-b border-[var(--border)]">
                        <th className="py-2">Medicine</th>
                        <th className="py-2">Batch</th>
                        <th className="py-2">Exp</th>
                        <th className="py-2 text-right">Boxes</th>
                        <th className="py-2 text-right">Cost</th>
                        <th className="py-2 text-right">Total</th>
                        <th className="py-2 text-center">Del</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {inwardItems.map((item, idx) => (
                        <tr key={idx}>
                          <td className="py-2 font-sans font-medium text-[var(--text-primary)]">{item.brandName}</td>
                          <td className="py-2 text-[var(--primary)]">{item.batchNumber}</td>
                          <td className="py-2 text-[var(--text-secondary)]">{item.expiryDate}</td>
                          <td className="py-2 text-right font-bold text-[var(--text-primary)]">
                            {item.totalBoxes}{item.bonusBoxes > 0 ? ` + ${item.bonusBoxes} free` : ''}
                          </td>
                          <td className="py-2 text-right text-[var(--text-primary)]">Rs. {item.costPriceBox}</td>
                          <td className="py-2 text-right text-[var(--success-text)] font-bold">Rs. {item.lineTotal?.toFixed(2)}</td>
                          <td className="py-2 text-center">
                            <button
                              onClick={() => setInwardItems(inwardItems.filter((_, i) => i !== idx))}
                              className="text-[var(--danger-text)] hover:text-[var(--danger-text)]"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          <div className="space-y-6">
            <div className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-2xl p-5 space-y-4">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Purchase Summary
              </h4>
              <div className="bg-[var(--bg-app)] p-4 rounded-xl border border-[var(--border)] space-y-2 text-xs font-mono">
                <div className="flex justify-between text-[var(--text-secondary)]">
                  <span>Total Items:</span>
                  <span>{inwardItems.length}</span>
                </div>
                <div className="flex justify-between text-base font-bold text-[var(--text-primary)] border-t border-[var(--border)] pt-2">
                  <span>Net Payable:</span>
                  <span className="text-[var(--primary)]">
                    Rs. {inwardItems.reduce((sum, i) => sum + i.lineTotal, 0).toFixed(2)}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-[var(--text-secondary)] mb-1">Paid to Company Now</label>
                <input
                  type="number"
                  value={inwardPaid}
                  onChange={(e) => setInwardPaid(e.target.value)}
                  placeholder="Rs. 0"
                  className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-xl px-3 py-2 text-xs font-mono text-[var(--text-primary)]"
                />
              </div>

              <button
                type="button"
                disabled={inwardItems.length === 0}
                onClick={handleSavePurchaseBill}
                className="w-full py-3 bg-[var(--btn-primary)] hover:bg-[var(--btn-primary-hover)] text-[var(--text-primary)] font-bold rounded-xl text-xs transition shadow-lg shadow-[var(--shadow-md)] disabled:opacity-50"
              >
                Save Purchase & Inward Stock
              </button>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'expiry' && <ExpiryAlerts />}

      {activeTab === 'reorder' && (
        <div className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-2xl p-5 space-y-4">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-[var(--primary)]" /> Low Stock & Reorder Alerts ({reorderData.length})
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="text-[var(--text-secondary)] border-b border-[var(--border)]">
                  <th className="py-2.5 px-3">Medicine</th>
                  <th className="py-2.5 px-3">Company</th>
                  <th className="py-2.5 px-3 text-right">Current Stock</th>
                  <th className="py-2.5 px-3 text-right">Reorder Threshold</th>
                  <th className="py-2.5 px-3 text-right">Deficit Needed</th>
                  <th className="py-2.5 px-3 text-center">Alert Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)] font-mono">
                {reorderData.map((item, idx) => (
                  <tr key={idx} className="hover:bg-[var(--bg-hover)] font-sans">
                    <td className="py-3 px-3 font-semibold text-[var(--text-primary)]">{item.medicine?.brandName}</td>
                    <td className="py-3 px-3 text-[var(--text-secondary)]">{item.medicine?.company?.name}</td>
                    <td className="py-3 px-3 text-right font-mono font-bold text-[var(--warning-text)]">{item.currentStockBoxes} boxes</td>
                    <td className="py-3 px-3 text-right font-mono text-[var(--text-secondary)]">{item.reorderLevelBoxes} boxes</td>
                    <td className="py-3 px-3 text-right font-mono font-bold text-[var(--danger-text)]">+{item.deficitBoxes} boxes</td>
                    <td className="py-3 px-3 text-center">
                      <span className={`px-2.5 py-0.5 rounded text-[10px] font-bold ${
                        item.status === 'OUT_OF_STOCK' ? 'bg-[var(--btn-danger)] text-white' : 'bg-[var(--warning-soft)] text-[var(--warning-text)] border border-[var(--warning)]/40'
                      }`}>
                        {item.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'claims' && (() => {
        const claimableBatches = batches.filter(b =>
          b.supplierCompany?._id === returnCompanyId &&
          b.totalBoxesAvailable > 0 &&
          (b.expiryStatus === 'expired' || b.expiryStatus === 'near_30_days')
        );
        const selectedClaimBatch = batches.find(b => b._id === selectedClaimBatchId) || null;
        const claimGross = returnCart.reduce((sum, i) => sum + i.lineTotal, 0);

        return (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-6">
              {/* Claim Builder */}
              <div className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-2xl p-5 space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] flex items-center gap-2">
                  <Undo2 className="w-4 h-4 text-[var(--danger-text)]" /> Purchase Return / Expiry Claim (to Pharma Company)
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-[var(--text-secondary)] mb-1">Select Pharma Company</label>
                    <select
                      value={returnCompanyId}
                      onChange={(e) => handleClaimCompanyChange(e.target.value)}
                      className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-xl px-3 py-2 text-xs text-[var(--text-primary)]"
                    >
                      <option value="">-- Choose Manufacturer --</option>
                      {companies.map(c => (
                        <option key={c._id} value={c._id}>{c.name} ({c.code})</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-[var(--text-secondary)] mb-1">Claimable Batch (Expired / Expiring ≤ 30 days)</label>
                    <select
                      value={selectedClaimBatchId}
                      onChange={(e) => handleSelectClaimBatch(e.target.value)}
                      disabled={!returnCompanyId || claimableBatches.length === 0}
                      className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-xl px-3 py-2 text-xs text-[var(--text-primary)] disabled:opacity-50"
                    >
                      <option value="">-- Pick Batch --</option>
                      {claimableBatches.map(b => (
                        <option key={b._id} value={b._id}>
                          {b.medicine?.brandName} • {b.batchNumber} ({b.expiryStatus === 'expired' ? 'EXPIRED' : `${b.daysToExpiry}d left`}) - {b.totalBoxesAvailable} boxes
                        </option>
                      ))}
                    </select>
                    {returnCompanyId && claimableBatches.length === 0 && (
                      <p className="text-[10px] text-[var(--text-muted)] mt-1">No expired/near-expiry batches from this company.</p>
                    )}
                  </div>
                </div>

                {selectedClaimBatch && (
                  <div className="bg-[var(--bg-app)] p-3 rounded-xl border border-[var(--danger)]/30 text-xs space-y-1">
                    <p className="font-bold text-[var(--danger-text)]">
                      {selectedClaimBatch.medicine?.brandName}
                      <span className="ml-2 font-mono text-[var(--primary)]">{selectedClaimBatch.batchNumber}</span>
                    </p>
                    <p className="text-[var(--text-secondary)]">
                      Expiry: {new Date(selectedClaimBatch.expiryDate).toLocaleDateString()} | Available: <strong className="text-[var(--warning-text)]">{selectedClaimBatch.totalBoxesAvailable} boxes</strong> | Cost rate: Rs. {selectedClaimBatch.costPriceBox?.toFixed(2)}/box
                    </p>
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 items-end">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-[var(--text-secondary)] mb-1">Claim Qty (Boxes)</label>
                    <input
                      type="number"
                      min="1"
                      max={selectedClaimBatch?.totalBoxesAvailable || ''}
                      value={claimQty}
                      onChange={(e) => setClaimQty(e.target.value)}
                      placeholder="0"
                      className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-lg px-2.5 py-1.5 text-xs font-mono text-[var(--text-primary)] text-right"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-[var(--text-secondary)] mb-1">Rate Rs/box</label>
                    <input
                      type="number"
                      min="0"
                      value={claimRate}
                      onChange={(e) => setClaimRate(e.target.value)}
                      className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-lg px-2.5 py-1.5 text-xs font-mono text-[var(--text-primary)] text-right"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-[var(--text-secondary)] mb-1">Reason</label>
                    <select
                      value={claimReason}
                      onChange={(e) => setClaimReason(e.target.value)}
                      className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-lg px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                    >
                      <option value="expired">Expired Stock</option>
                      <option value="near_expiry">Near Expiry Return</option>
                      <option value="damaged">Damaged / Defective</option>
                    </select>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddClaimLine}
                    disabled={!selectedClaimBatch}
                    className="py-1.5 bg-[var(--btn-danger)] hover:bg-[var(--btn-danger-hover)] disabled:opacity-40 text-white font-bold rounded-lg text-xs flex items-center justify-center gap-1 transition"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add to Claim
                  </button>
                </div>
              </div>

              {/* Claim Cart */}
              <div className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-2xl p-5 space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  Claim Lines ({returnCart.length})
                </h4>
                {returnCart.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)] text-center py-6">No claim lines added yet. Pick an expired/near-expiry batch above.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left font-mono">
                      <thead>
                        <tr className="text-[var(--text-secondary)] border-b border-[var(--border)]">
                          <th className="py-2">Medicine</th>
                          <th className="py-2">Batch</th>
                          <th className="py-2">Reason</th>
                          <th className="py-2 text-right">Qty</th>
                          <th className="py-2 text-right">Rate</th>
                          <th className="py-2 text-right">Total</th>
                          <th className="py-2 text-center">Del</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border)]">
                        {returnCart.map((item, idx) => (
                          <tr key={idx}>
                            <td className="py-2 font-sans font-medium text-[var(--text-primary)]">{item.brandName}</td>
                            <td className="py-2 text-[var(--primary)]">{item.batchNumber}</td>
                            <td className="py-2 text-[var(--danger-text)] capitalize">{item.reason.replace('_', ' ')}</td>
                            <td className="py-2 text-right font-bold text-[var(--text-primary)]">{item.quantityBoxes}</td>
                            <td className="py-2 text-right text-[var(--text-primary)]">Rs. {Number(item.ratePerBox).toFixed(2)}</td>
                            <td className="py-2 text-right text-[var(--success-text)] font-bold">Rs. {item.lineTotal.toFixed(2)}</td>
                            <td className="py-2 text-center">
                              <button
                                type="button"
                                onClick={() => handleRemoveClaimLine(idx)}
                                className="text-[var(--danger-text)] hover:text-[var(--danger-text)]"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Claim History */}
              <div className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-2xl p-5 space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  Purchase Return / Claim History ({returnClaims.length})
                </h4>
                {returnClaims.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)] text-center py-6">No expiry claims recorded yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead>
                        <tr className="text-[var(--text-secondary)] border-b border-[var(--border)]">
                          <th className="py-2 px-2">Claim #</th>
                          <th className="py-2 px-2">Date</th>
                          <th className="py-2 px-2">Company</th>
                          <th className="py-2 px-2">Items</th>
                          <th className="py-2 px-2 text-right">Debit Amount</th>
                          <th className="py-2 px-2 text-center">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border)] font-mono">
                        {returnClaims.map((claim) => (
                          <tr key={claim._id} className="hover:bg-[var(--bg-hover)] font-sans">
                            <td className="py-2.5 px-2 font-mono font-bold text-[var(--danger-text)]">#{claim.claimNumber}</td>
                            <td className="py-2.5 px-2 text-[var(--text-secondary)]">{new Date(claim.claimDate).toLocaleDateString()}</td>
                            <td className="py-2.5 px-2 text-[var(--text-primary)]">{claim.company?.name || '-'}</td>
                            <td className="py-2.5 px-2 text-right text-[var(--text-primary)]">{claim.items?.length || 0}</td>
                            <td className="py-2.5 px-2 text-right font-bold text-[var(--success-text)]">Rs. {Number(claim.totalAmount || 0).toLocaleString()}</td>
                            <td className="py-2.5 px-2 text-center">
                              <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                claim.status === 'settled' ? 'bg-[var(--success-soft)] text-[var(--success-text)]' : claim.status === 'rejected' ? 'bg-[var(--danger-soft)] text-[var(--danger-text)]' : 'bg-[var(--warning-soft)] text-[var(--warning-text)]'
                              }`}>
                                {claim.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            {/* Summary */}
            <div className="space-y-6">
              <div className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-2xl p-5 space-y-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">Claim Summary</h4>
                <div className="bg-[var(--bg-app)] p-4 rounded-xl border border-[var(--border)] space-y-2 text-xs font-mono">
                  <div className="flex justify-between text-[var(--text-secondary)]">
                    <span>Company:</span>
                    <span className="font-bold text-[var(--danger-text)]">{companies.find(c => c._id === returnCompanyId)?.name || '-'}</span>
                  </div>
                  <div className="flex justify-between text-[var(--text-secondary)]">
                    <span>Items:</span>
                    <span className="font-bold text-[var(--text-primary)]">{returnCart.length}</span>
                  </div>
                  <div className="flex justify-between text-base font-bold text-[var(--text-primary)] border-t border-[var(--border)] pt-2">
                    <span>Total Debit Note:</span>
                    <span className="text-[var(--success-text)]">Rs. {claimGross.toFixed(2)}</span>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-[var(--text-secondary)] mb-1">Remarks / Claim Notes</label>
                  <textarea
                    rows="2"
                    value={claimNotes}
                    onChange={(e) => setClaimNotes(e.target.value)}
                    placeholder="e.g. Batch returned with expiry claim form..."
                    className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-xl p-2.5 text-xs text-[var(--text-primary)]"
                  />
                </div>

                <button
                  type="button"
                  disabled={returnCart.length === 0}
                  onClick={handleSubmitPurchaseReturn}
                  className="w-full py-3 bg-[var(--btn-danger)] hover:bg-[var(--btn-danger-hover)] disabled:opacity-50 text-white font-bold rounded-xl text-xs transition shadow-lg shadow-[var(--shadow-md)] flex items-center justify-center gap-2"
                >
                  <Undo2 className="w-4 h-4" /> Submit Expiry Claim & Debit Company
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {activeTab === 'gatepass' && (() => {
        const uniqueRoutes = [...new Set(openInvoices.map(b => b.customer?.routeArea).filter(Boolean))];
        const visibleInvoices = openInvoices.filter(b => !gpRoute || b.customer?.routeArea === gpRoute);
        const selectedList = openInvoices.filter(b => selectedInvoiceIds.includes(b._id));
        const collectible = bill => Number(bill.creditAmount) || 0;
        const totalToCollect = selectedList.reduce((sum, b) => sum + collectible(b), 0);
        const totalBillAmount = selectedList.reduce((sum, b) => sum + (Number(b.netAmount) || 0), 0);

        return (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-6">
              {/* Invoice Picker */}
              <div className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-2xl p-5 space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <ClipboardList className="w-4 h-4 text-[var(--primary)]" /> Create Route Gate Pass (Dispatch Sheet)
                  </span>
                  <span className="font-mono text-[var(--text-muted)]">Open Invoices: {visibleInvoices.length}</span>
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-[var(--text-secondary)] mb-1">Route Area</label>
                    <select
                      value={gpRoute}
                      onChange={(e) => { setGpRoute(e.target.value); setSelectedInvoiceIds([]); }}
                      className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-xl px-3 py-2 text-xs text-[var(--text-primary)]"
                    >
                      <option value="">-- Choose Route --</option>
                      {uniqueRoutes.map(r => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {visibleInvoices.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)] text-center py-8">
                    No pending/dispatched invoices{gpRoute ? ` for ${gpRoute}` : ''} right now. Create a sales invoice first in Sales & Invoices.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead>
                        <tr className="border-b border-[var(--border)] text-[var(--text-secondary)] font-semibold text-[11px]">
                          <th className="py-2.5 px-2">Include</th>
                          <th className="py-2.5 px-2">Invoice #</th>
                          <th className="py-2.5 px-2">Medical Store</th>
                          <th className="py-2.5 px-2 text-center">Payment</th>
                          <th className="py-2.5 px-2 text-right">Bill Amount</th>
                          <th className="py-2.5 px-2 text-right">Cash to Collect</th>
                          <th className="py-2.5 px-2 text-center">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border)] font-mono">
                        {visibleInvoices.map((b) => (
                          <tr
                            key={b._id}
                            className={`hover:bg-[var(--bg-hover)] cursor-pointer ${selectedInvoiceIds.includes(b._id) ? 'bg-[var(--primary-soft)]' : ''}`}
                            onClick={() => handleToggleInvoice(b._id)}
                          >
                            <td className="py-2.5 px-2 text-center">
                              <input
                                type="checkbox"
                                checked={selectedInvoiceIds.includes(b._id)}
                                onChange={() => handleToggleInvoice(b._id)}
                                onClick={(e) => e.stopPropagation()}
                                className="w-3.5 h-3.5 accent-blue-500"
                              />
                            </td>
                            <td className="py-2.5 px-2 text-[var(--primary)] font-bold">#{b.invoiceNumber}</td>
                            <td className="py-2.5 px-2 font-sans">
                              <span className="font-semibold text-[var(--text-primary)]">{b.customer?.storeName || 'Store'}</span>
                              <span className="block text-[10px] text-[var(--text-muted)]">{b.customer?.routeArea} • {b.customer?.phone || ''}</span>
                            </td>
                            <td className="py-2.5 px-2 text-center">
                              <span className={`px-1.5 py-0.5 rounded text-[10px] uppercase font-bold ${b.paymentMode === 'cash' ? 'bg-[var(--success-soft)] text-[var(--success-text)]' : 'bg-[var(--primary-soft)] text-[var(--primary)]'}`}>
                                {b.paymentMode}
                              </span>
                            </td>
                            <td className="py-2.5 px-2 text-right font-bold text-[var(--text-primary)]">Rs. {Number(b.netAmount || 0).toLocaleString()}</td>
                            <td className="py-2.5 px-2 text-right text-[var(--warning-text)] font-bold">Rs. {collectible(b).toLocaleString()}</td>
                            <td className="py-2.5 px-2 text-center">
                              <span className="text-[10px] font-bold uppercase text-[var(--text-secondary)]">{b.deliveryStatus}</span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Existing Sheets */}
              <div className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-2xl p-5 space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] flex items-center gap-2">
                  <Truck className="w-4 h-4 text-[var(--primary)]" /> Existing Gate Pass Sheets ({deliverySheets.length})
                </h4>
                {deliverySheets.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)] text-center py-6">No delivery sheets created yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead>
                        <tr className="text-[var(--text-secondary)] border-b border-[var(--border)]">
                          <th className="py-2 px-2">Gate Pass #</th>
                          <th className="py-2 px-2">Date</th>
                          <th className="py-2 px-2">Rider</th>
                          <th className="py-2 px-2">Route</th>
                          <th className="py-2 px-2 text-right">Invoices</th>
                          <th className="py-2 px-2 text-right">To Collect</th>
                          <th className="py-2 px-2 text-right">Collected</th>
                          <th className="py-2 px-2 text-center">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border)] font-mono">
                        {deliverySheets.map((s) => (
                          <tr key={s._id} className="hover:bg-[var(--bg-hover)] font-sans">
                            <td className="py-2.5 px-2 font-mono font-bold text-[var(--primary)]">#{s.sheetNumber}</td>
                            <td className="py-2.5 px-2 text-[var(--text-secondary)]">{new Date(s.date).toLocaleDateString()}</td>
                            <td className="py-2.5 px-2 text-[var(--text-primary)]">{s.deliveryBoy?.name || '-'}</td>
                            <td className="py-2.5 px-2 text-[var(--text-secondary)]">{s.routeArea}</td>
                            <td className="py-2.5 px-2 text-right font-bold text-[var(--text-primary)]">{s.totalInvoicesCount}</td>
                            <td className="py-2.5 px-2 text-right text-[var(--warning-text)]">Rs. {Number(s.totalAmountToCollect || 0).toLocaleString()}</td>
                            <td className="py-2.5 px-2 text-right text-[var(--success-text)]">Rs. {Number(s.totalAmountCollected || 0).toLocaleString()}</td>
                            <td className="py-2.5 px-2 text-center">
                              <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                s.status === 'completed' ? 'bg-[var(--success-soft)] text-[var(--success-text)]' : s.status === 'partial' ? 'bg-[var(--warning-soft)] text-[var(--warning-text)]' : 'bg-[var(--primary-soft)] text-[var(--primary)]'
                              }`}>
                                {s.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            {/* Summary */}
            <div className="space-y-6">
              <div className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-2xl p-5 space-y-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">Gate Pass Summary</h4>
                <div className="bg-[var(--bg-app)] p-4 rounded-xl border border-[var(--border)] space-y-2 text-xs font-mono">
                  <div className="flex justify-between text-[var(--text-secondary)]">
                    <span>Selected Invoices:</span>
                    <span className="font-bold text-[var(--text-primary)]">{selectedList.length}</span>
                  </div>
                  <div className="flex justify-between text-[var(--text-secondary)]">
                    <span>Route:</span>
                    <span className="font-bold text-[var(--primary)]">{gpRoute || '-'}</span>
                  </div>
                  <div className="flex justify-between text-[var(--text-secondary)]">
                    <span>Total Bill Value:</span>
                    <span className="font-bold text-[var(--text-primary)]">Rs. {totalBillAmount.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between text-base font-bold text-[var(--text-primary)] border-t border-[var(--border)] pt-2">
                    <span>Cash to Collect:</span>
                    <span className="text-[var(--warning-text)]">Rs. {totalToCollect.toLocaleString()}</span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={selectedInvoiceIds.length === 0}
                  onClick={handleCreateGatePass}
                  className="w-full py-3 bg-[var(--btn-primary)] hover:bg-[var(--btn-primary-hover)] disabled:opacity-50 text-white font-bold rounded-xl text-xs transition shadow-lg shadow-[var(--shadow-md)] flex items-center justify-center gap-2"
                >
                  <Truck className="w-4 h-4" /> Create Gate Pass & Mark Dispatched
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {damageBatch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-[var(--bg-surface)] border border-[var(--border-strong)] rounded-2xl w-full max-w-md p-6 space-y-4 shadow-[var(--shadow-lg)]">
            <h3 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[var(--danger-text)]" /> Record Damaged / Leaked Stock
            </h3>
            <div className="text-xs text-[var(--text-primary)] bg-[var(--bg-app)] p-3 rounded-xl border border-[var(--border)] space-y-1">
              <p>Medicine: <strong className="text-[var(--primary)]">{damageBatch.medicine?.brandName}</strong></p>
              <p>Batch: <span className="font-mono text-[var(--text-primary)]">{damageBatch.batchNumber}</span> | Available: <span className="font-mono text-[var(--warning-text)]">{damageBatch.totalBoxesAvailable} boxes</span></p>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-[var(--text-secondary)] mb-1">Damaged Boxes</label>
              <input
                type="number"
                min="1"
                step="1"
                max={damageBatch.totalBoxesAvailable}
                value={damageBoxes}
                onChange={(e) => setDamageBoxes(e.target.value)}
                placeholder="Whole boxes damaged / leaked"
                className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-xl px-3 py-2 text-xs font-mono text-[var(--text-primary)]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-[var(--text-secondary)] mb-1">Reason / Notes</label>
              <select
                value={damageReason}
                onChange={(e) => setDamageReason(e.target.value)}
                className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-xl px-3 py-2 text-xs text-[var(--text-primary)]"
              >
                <option value="Leakage / Breakage">Leakage / Breakage in Transit</option>
                <option value="Packaging Torn">Carton / Strip Packaging Torn</option>
                <option value="Expired in Godown">Expired in Godown</option>
                <option value="Quality Defect">Manufacturer Defect</option>
              </select>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDamageBatch(null)}
                className="px-4 py-2 bg-[var(--bg-subtle)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] rounded-xl text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleRecordDamage}
                className="px-4 py-2 bg-[var(--btn-danger)] hover:bg-[var(--btn-danger-hover)] text-white font-bold rounded-xl text-xs shadow-lg shadow-[var(--shadow-md)]"
              >
                Deduct Damaged Stock
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
