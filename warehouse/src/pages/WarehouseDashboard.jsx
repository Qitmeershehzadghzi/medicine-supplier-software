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
  const [expiryData, setExpiryData] = useState(null);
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
  const [deliveryBoys, setDeliveryBoys] = useState([]);
  const [openInvoices, setOpenInvoices] = useState([]);
  const [deliverySheets, setDeliverySheets] = useState([]);
  const [gpBoyId, setGpBoyId] = useState('');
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
    fetchData();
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

  const fetchData = async () => {
    setLoading(true);
    try {
      const [cRes, mRes, bRes, expRes, reRes] = await Promise.all([
        api.get('/companies'),
        api.get('/medicines'),
        api.get('/inventory/batches'),
        api.get('/inventory/expiry-alerts'),
        api.get('/inventory/reorder-alerts')
      ]);

      if (cRes.data.success) setCompanies(cRes.data.data);
      if (mRes.data.success) setMedicines(mRes.data.data);
      if (bRes.data.success) setBatches(bRes.data.data);
      if (expRes.data.success) setExpiryData(expRes.data.data);
      if (reRes.data.success) setReorderData(reRes.data.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const fetchGatepassData = async () => {
    try {
      const [boysRes, salesRes, sheetsRes] = await Promise.all([
        api.get('/delivery/delivery-boys'),
        api.get('/sales'),
        api.get('/delivery/sheets')
      ]);

      if (boysRes.data.success) setDeliveryBoys(boysRes.data.data);
      if (sheetsRes.data.success) setDeliverySheets(sheetsRes.data.data);

      if (salesRes.data.success) {
        // Exclude invoices already riding on an open (active/partial) gate pass
        const occupied = new Set();
        (sheetsRes.data.data || [])
          .filter(s => s.status === 'active' || s.status === 'partial')
          .forEach(s => (s.invoices || []).forEach(inv => occupied.add(String(inv.salesBill))));

        const open = (salesRes.data.data || []).filter(b =>
          (b.deliveryStatus === 'pending' || b.deliveryStatus === 'dispatched') &&
          !occupied.has(String(b._id))
        );
        setOpenInvoices(open);

        const firstBoy = boysRes.data.data?.[0]?._id || '';
        const firstRoute = open.map(b => b.customer?.routeArea).find(Boolean) || '';
        setGpBoyId(prev => prev || firstBoy);
        setGpRoute(prev => prev || firstRoute);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleToggleInvoice = (invoiceId) => {
    setSelectedInvoiceIds(prev =>
      prev.includes(invoiceId) ? prev.filter(id => id !== invoiceId) : [...prev, invoiceId]
    );
  };

  const handleCreateGatePass = async () => {
    if (!gpBoyId) {
      setMsg({ type: 'error', text: 'Please select a delivery boy / rider' });
      return;
    }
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
        deliveryBoyId: gpBoyId,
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
      console.error(err);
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
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 flex flex-col md:flex-row items-center justify-between gap-4 shadow-xl">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center border border-amber-500/30">
            <Warehouse className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-black text-white">Warehouse & Inventory Management</h1>
            <p className="text-xs text-slate-400">Stock inward, multi-batch expiry radar, FEFO engine & reorder alerts</p>
          </div>
        </div>

        <div className="flex bg-slate-950 p-1.5 rounded-xl border border-slate-800 space-x-1">
          <button
            onClick={() => setActiveTab('inventory')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${
              activeTab === 'inventory' ? 'bg-amber-600 text-white shadow-md' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Boxes className="w-3.5 h-3.5" /> All Batches
          </button>
          <button
            onClick={() => setActiveTab('inward')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${
              activeTab === 'inward' ? 'bg-teal-600 text-white shadow-md' : 'text-slate-400 hover:text-white'
            }`}
          >
            <ArrowDownLeft className="w-3.5 h-3.5" /> Stock Inward
          </button>
          <button
            onClick={() => setActiveTab('expiry')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${
              activeTab === 'expiry' ? 'bg-red-600 text-white shadow-md' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Clock className="w-3.5 h-3.5" /> Expiry Radar
          </button>
          <button
            onClick={() => setActiveTab('reorder')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${
              activeTab === 'reorder' ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-400 hover:text-white'
            }`}
          >
            <AlertCircle className="w-3.5 h-3.5" /> Reorder Level
          </button>
          <button
            onClick={() => setActiveTab('gatepass')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${
              activeTab === 'gatepass' ? 'bg-blue-600 text-white shadow-md' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Truck className="w-3.5 h-3.5" /> Gate Pass
          </button>
          <button
            onClick={() => setActiveTab('claims')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${
              activeTab === 'claims' ? 'bg-rose-600 text-white shadow-md' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Undo2 className="w-3.5 h-3.5" /> Expiry Claims
          </button>
        </div>
      </div>

      {msg.text && (
        <div className={`p-3 rounded-xl text-xs font-medium flex items-center gap-2 border ${
          msg.type === 'error' ? 'bg-red-500/10 border-red-500/30 text-red-400' : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
        }`}>
          {msg.type === 'error' ? <AlertTriangle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
          {msg.text}
        </div>
      )}

      {activeTab === 'inventory' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
              <Boxes className="w-4 h-4 text-amber-400" /> Active Multi-Batch Stocks ({filteredBatches.length})
            </h3>
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search by Medicine, Batch..."
                className="w-full bg-slate-950 border border-slate-700 pl-9 pr-3 py-1.5 rounded-xl text-xs text-white focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 font-semibold text-[11px]">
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
              <tbody className="divide-y divide-slate-800/60 font-mono">
                {filteredBatches.map((b) => {
                  let statusBadge = (
                    <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 text-[10px]">
                      Active ({b.daysToExpiry}d)
                    </span>
                  );
                  if (b.expiryStatus === 'expired') {
                    statusBadge = (
                      <span className="px-2 py-0.5 rounded bg-red-500/20 text-red-400 border border-red-500/40 text-[10px] font-bold">
                        EXPIRED
                      </span>
                    );
                  } else if (b.expiryStatus === 'near_30_days') {
                    statusBadge = (
                      <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] font-bold">
                        Near Expiry ({b.daysToExpiry}d)
                      </span>
                    );
                  }

                  return (
                    <tr key={b._id} className="hover:bg-slate-800/40 font-sans">
                      <td className="py-3 px-3 font-semibold text-white">
                        {b.medicine?.brandName}
                        <span className="block text-[10px] text-slate-500 font-normal">{b.medicine?.genericFormula}</span>
                      </td>
                      <td className="py-3 px-3 text-slate-400 text-xs">{b.supplierCompany?.name || b.medicine?.company?.name || 'GSK'}</td>
                      <td className="py-3 px-3 font-mono font-bold text-teal-300">{b.batchNumber}</td>
                      <td className="py-3 px-3 font-mono text-slate-300">{new Date(b.expiryDate).toLocaleDateString()}</td>
                      <td className="py-3 px-3 text-right font-mono font-bold text-white text-sm">
                        {b.totalBoxesAvailable?.toLocaleString()}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-slate-400">Rs. {b.costPriceBox?.toFixed(2)}</td>
                      <td className="py-3 px-3 text-right font-mono font-bold text-emerald-400">Rs. {b.tpPriceBox?.toFixed(2)}</td>
                      <td className="py-3 px-3 text-center">{statusBadge}</td>
                      <td className="py-3 px-3 text-center">
                        <button
                          onClick={() => setDamageBatch(b)}
                          className="px-2 py-1 rounded bg-slate-800 hover:bg-red-950/60 text-slate-400 hover:text-red-400 border border-slate-700 hover:border-red-800 text-[10px] transition"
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
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                <ArrowDownLeft className="w-4 h-4 text-teal-400" /> Inward Stock Entry Form
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">Select Pharma Company</label>
                  <select
                    value={inwardCompany}
                    onChange={(e) => setInwardCompany(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                  >
                    <option value="">-- Choose Manufacturer --</option>
                    {companies.map(c => (
                      <option key={c._id} value={c._id}>{c.name} ({c.code})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">Company Bill / Invoice No</label>
                  <input
                    type="text"
                    value={inwardBillNo}
                    onChange={(e) => setInwardBillNo(e.target.value)}
                    placeholder="e.g. GSK-INV-2026-90"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono"
                  />
                </div>
              </div>

              <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-3">
                <p className="text-xs font-bold text-teal-300">Add Medicine Item & Batch</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Medicine</label>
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
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                    >
                      <option value="">-- Pick Medicine --</option>
                      {medicines.map(m => (
                        <option key={m._id} value={m._id}>{m.brandName}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Batch Number</label>
                    <input
                      type="text"
                      value={inwardBatchNo}
                      onChange={(e) => setInwardBatchNo(e.target.value)}
                      placeholder="e.g. B-901"
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Expiry Date</label>
                    <input
                      type="date"
                      value={inwardExp}
                      onChange={(e) => setInwardExp(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-1">
                  <div>
                    <label className="block text-[9px] font-bold text-slate-400 uppercase">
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
                      className="w-full bg-slate-900 border border-slate-700 rounded p-1.5 text-xs font-mono text-white text-center"
                    />
                  </div>
                  <div>
                    <label className="block text-[9px] font-bold text-slate-400 uppercase">Boxes</label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      placeholder="0"
                      value={inwardBoxes}
                      onChange={(e) => setInwardBoxes(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-700 rounded p-1.5 text-xs font-mono text-white text-center"
                    />
                  </div>
                  <div>
                    <label className="block text-[9px] font-bold text-emerald-400 uppercase">Scheme Free Boxes</label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      placeholder="0"
                      value={inwardBonusBoxes}
                      onChange={(e) => setInwardBonusBoxes(e.target.value)}
                      className="w-full bg-slate-900 border border-emerald-600/40 rounded p-1.5 text-xs font-mono text-emerald-300 text-center"
                    />
                  </div>
                </div>
                <p className="text-[10px] text-slate-500">Whole boxes only — cartons are converted to boxes automatically (strips / loose pieces not traded).</p>

                <div className="grid grid-cols-4 gap-2 pt-1 items-end">
                  <div>
                    <label className="block text-[9px] font-bold text-slate-400 uppercase">Cost (Rs/box)</label>
                    <input
                      type="number"
                      value={inwardCost}
                      onChange={(e) => setInwardCost(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-700 rounded p-1.5 text-xs font-mono text-white text-right"
                    />
                  </div>
                  <div>
                    <label className="block text-[9px] font-bold text-slate-400 uppercase">TP (Rs/box)</label>
                    <input
                      type="number"
                      value={inwardTp}
                      onChange={(e) => setInwardTp(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-700 rounded p-1.5 text-xs font-mono text-white text-right"
                    />
                  </div>
                  <div>
                    <label className="block text-[9px] font-bold text-slate-400 uppercase">Disc %</label>
                    <input
                      type="number"
                      value={inwardDisc}
                      onChange={(e) => setInwardDisc(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-700 rounded p-1.5 text-xs font-mono text-white text-right"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleAddInwardItem}
                    className="py-1.5 bg-teal-500 hover:bg-teal-600 text-slate-950 font-bold rounded text-xs flex items-center justify-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Inward
                  </button>
                </div>
              </div>

            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Inward Stock Items ({inwardItems.length})
              </h4>
              {inwardItems.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-6">No inward items added yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left font-mono">
                    <thead>
                      <tr className="text-slate-400 border-b border-slate-800">
                        <th className="py-2">Medicine</th>
                        <th className="py-2">Batch</th>
                        <th className="py-2">Exp</th>
                        <th className="py-2 text-right">Boxes</th>
                        <th className="py-2 text-right">Cost</th>
                        <th className="py-2 text-right">Total</th>
                        <th className="py-2 text-center">Del</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                      {inwardItems.map((item, idx) => (
                        <tr key={idx}>
                          <td className="py-2 font-sans font-medium text-white">{item.brandName}</td>
                          <td className="py-2 text-teal-300">{item.batchNumber}</td>
                          <td className="py-2 text-slate-400">{item.expiryDate}</td>
                          <td className="py-2 text-right font-bold text-white">
                            {item.totalBoxes}{item.bonusBoxes > 0 ? ` + ${item.bonusBoxes} free` : ''}
                          </td>
                          <td className="py-2 text-right text-slate-300">Rs. {item.costPriceBox}</td>
                          <td className="py-2 text-right text-emerald-400 font-bold">Rs. {item.lineTotal?.toFixed(2)}</td>
                          <td className="py-2 text-center">
                            <button
                              onClick={() => setInwardItems(inwardItems.filter((_, i) => i !== idx))}
                              className="text-red-400 hover:text-red-300"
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
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Purchase Summary
              </h4>
              <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2 text-xs font-mono">
                <div className="flex justify-between text-slate-400">
                  <span>Total Items:</span>
                  <span>{inwardItems.length}</span>
                </div>
                <div className="flex justify-between text-base font-bold text-white border-t border-slate-800 pt-2">
                  <span>Net Payable:</span>
                  <span className="text-teal-300">
                    Rs. {inwardItems.reduce((sum, i) => sum + i.lineTotal, 0).toFixed(2)}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">Paid to Company Now</label>
                <input
                  type="number"
                  value={inwardPaid}
                  onChange={(e) => setInwardPaid(e.target.value)}
                  placeholder="Rs. 0"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-white"
                />
              </div>

              <button
                type="button"
                disabled={inwardItems.length === 0}
                onClick={handleSavePurchaseBill}
                className="w-full py-3 bg-teal-500 hover:bg-teal-600 text-slate-950 font-black rounded-xl text-xs transition shadow-lg shadow-teal-500/20 disabled:opacity-50"
              >
                Save Purchase & Inward Stock
              </button>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'expiry' && expiryData && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-red-950/30 border border-red-800/50 p-5 rounded-2xl">
              <span className="text-xs font-bold text-red-400 uppercase">Already Expired</span>
              <p className="text-2xl font-black text-white mt-1">{expiryData.summary?.expiredCount} Batches</p>
              <p className="text-xs font-mono text-red-300 mt-1">Loss Value: Rs. {expiryData.summary?.expiredValue?.toLocaleString()}</p>
            </div>
            <div className="bg-amber-950/30 border border-amber-800/50 p-5 rounded-2xl">
              <span className="text-xs font-bold text-amber-400 uppercase">Expiring in 30 Days</span>
              <p className="text-2xl font-black text-white mt-1">{expiryData.summary?.near30Count} Batches</p>
              <p className="text-xs font-mono text-amber-300 mt-1">At Risk: Rs. {expiryData.summary?.near30Value?.toLocaleString()}</p>
            </div>
            <div className="bg-blue-950/30 border border-blue-800/50 p-5 rounded-2xl">
              <span className="text-xs font-bold text-blue-400 uppercase">Expiring in 90 Days</span>
              <p className="text-2xl font-black text-white mt-1">{expiryData.summary?.near90Count} Batches</p>
              <p className="text-xs font-mono text-blue-300 mt-1">Value: Rs. {expiryData.summary?.near90Value?.toLocaleString()}</p>
            </div>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Near-Expiry Watchlist
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="text-slate-400 border-b border-slate-800">
                    <th className="py-2.5 px-3">Medicine</th>
                    <th className="py-2.5 px-3">Batch</th>
                    <th className="py-2.5 px-3">Expiry Date</th>
                    <th className="py-2.5 px-3 text-right">Available Boxes</th>
                    <th className="py-2.5 px-3 text-right">Stock Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-mono">
                  {expiryData.near30Days?.map((b) => (
                    <tr key={b._id} className="hover:bg-slate-800/40 font-sans">
                      <td className="py-3 px-3 font-semibold text-white">{b.medicine?.brandName}</td>
                      <td className="py-3 px-3 font-mono text-teal-300">{b.batchNumber}</td>
                      <td className="py-3 px-3 font-mono text-amber-300">{new Date(b.expiryDate).toLocaleDateString()}</td>
                      <td className="py-3 px-3 text-right font-mono font-bold text-white">{b.totalBoxesAvailable}</td>
                      <td className="py-3 px-3 text-right font-mono text-slate-300">Rs. {(b.totalBoxesAvailable * b.costPriceBox).toLocaleString()}</td>
                    </tr>
                  ))}
                  {expiryData.expired?.map((b) => (
                    <tr key={b._id} className="hover:bg-slate-800/40 font-sans bg-red-950/20">
                      <td className="py-3 px-3 font-semibold text-red-200">{b.medicine?.brandName}</td>
                      <td className="py-3 px-3 font-mono text-red-400">{b.batchNumber}</td>
                      <td className="py-3 px-3 font-mono text-red-400">{new Date(b.expiryDate).toLocaleDateString()}</td>
                      <td className="py-3 px-3 text-right font-mono font-bold text-red-300">{b.totalBoxesAvailable}</td>
                      <td className="py-3 px-3 text-right font-mono text-red-400">Rs. {(b.totalBoxesAvailable * b.costPriceBox).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'reorder' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-indigo-400" /> Low Stock & Reorder Alerts ({reorderData.length})
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="text-slate-400 border-b border-slate-800">
                  <th className="py-2.5 px-3">Medicine</th>
                  <th className="py-2.5 px-3">Company</th>
                  <th className="py-2.5 px-3 text-right">Current Stock</th>
                  <th className="py-2.5 px-3 text-right">Reorder Threshold</th>
                  <th className="py-2.5 px-3 text-right">Deficit Needed</th>
                  <th className="py-2.5 px-3 text-center">Alert Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800 font-mono">
                {reorderData.map((item, idx) => (
                  <tr key={idx} className="hover:bg-slate-800/40 font-sans">
                    <td className="py-3 px-3 font-semibold text-white">{item.medicine?.brandName}</td>
                    <td className="py-3 px-3 text-slate-400">{item.medicine?.company?.name}</td>
                    <td className="py-3 px-3 text-right font-mono font-bold text-amber-300">{item.currentStockBoxes} boxes</td>
                    <td className="py-3 px-3 text-right font-mono text-slate-400">{item.reorderLevelBoxes} boxes</td>
                    <td className="py-3 px-3 text-right font-mono font-bold text-red-400">+{item.deficitBoxes} boxes</td>
                    <td className="py-3 px-3 text-center">
                      <span className={`px-2.5 py-0.5 rounded text-[10px] font-bold ${
                        item.status === 'OUT_OF_STOCK' ? 'bg-red-600 text-white' : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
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
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                  <Undo2 className="w-4 h-4 text-rose-400" /> Purchase Return / Expiry Claim (to Pharma Company)
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">Select Pharma Company</label>
                    <select
                      value={returnCompanyId}
                      onChange={(e) => handleClaimCompanyChange(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                    >
                      <option value="">-- Choose Manufacturer --</option>
                      {companies.map(c => (
                        <option key={c._id} value={c._id}>{c.name} ({c.code})</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">Claimable Batch (Expired / Expiring ≤ 30 days)</label>
                    <select
                      value={selectedClaimBatchId}
                      onChange={(e) => handleSelectClaimBatch(e.target.value)}
                      disabled={!returnCompanyId || claimableBatches.length === 0}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white disabled:opacity-50"
                    >
                      <option value="">-- Pick Batch --</option>
                      {claimableBatches.map(b => (
                        <option key={b._id} value={b._id}>
                          {b.medicine?.brandName} • {b.batchNumber} ({b.expiryStatus === 'expired' ? 'EXPIRED' : `${b.daysToExpiry}d left`}) - {b.totalBoxesAvailable} boxes
                        </option>
                      ))}
                    </select>
                    {returnCompanyId && claimableBatches.length === 0 && (
                      <p className="text-[10px] text-slate-500 mt-1">No expired/near-expiry batches from this company.</p>
                    )}
                  </div>
                </div>

                {selectedClaimBatch && (
                  <div className="bg-slate-950 p-3 rounded-xl border border-rose-500/30 text-xs space-y-1">
                    <p className="font-bold text-rose-300">
                      {selectedClaimBatch.medicine?.brandName}
                      <span className="ml-2 font-mono text-teal-300">{selectedClaimBatch.batchNumber}</span>
                    </p>
                    <p className="text-slate-400">
                      Expiry: {new Date(selectedClaimBatch.expiryDate).toLocaleDateString()} | Available: <strong className="text-amber-300">{selectedClaimBatch.totalBoxesAvailable} boxes</strong> | Cost rate: Rs. {selectedClaimBatch.costPriceBox?.toFixed(2)}/box
                    </p>
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 items-end">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Claim Qty (Boxes)</label>
                    <input
                      type="number"
                      min="1"
                      max={selectedClaimBatch?.totalBoxesAvailable || ''}
                      value={claimQty}
                      onChange={(e) => setClaimQty(e.target.value)}
                      placeholder="0"
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white text-right"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Rate Rs/box</label>
                    <input
                      type="number"
                      min="0"
                      value={claimRate}
                      onChange={(e) => setClaimRate(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white text-right"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Reason</label>
                    <select
                      value={claimReason}
                      onChange={(e) => setClaimReason(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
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
                    className="py-1.5 bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white font-bold rounded-lg text-xs flex items-center justify-center gap-1 transition"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add to Claim
                  </button>
                </div>
              </div>

              {/* Claim Cart */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Claim Lines ({returnCart.length})
                </h4>
                {returnCart.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-6">No claim lines added yet. Pick an expired/near-expiry batch above.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left font-mono">
                      <thead>
                        <tr className="text-slate-400 border-b border-slate-800">
                          <th className="py-2">Medicine</th>
                          <th className="py-2">Batch</th>
                          <th className="py-2">Reason</th>
                          <th className="py-2 text-right">Qty</th>
                          <th className="py-2 text-right">Rate</th>
                          <th className="py-2 text-right">Total</th>
                          <th className="py-2 text-center">Del</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800">
                        {returnCart.map((item, idx) => (
                          <tr key={idx}>
                            <td className="py-2 font-sans font-medium text-white">{item.brandName}</td>
                            <td className="py-2 text-teal-300">{item.batchNumber}</td>
                            <td className="py-2 text-rose-300 capitalize">{item.reason.replace('_', ' ')}</td>
                            <td className="py-2 text-right font-bold text-white">{item.quantityBoxes}</td>
                            <td className="py-2 text-right text-slate-300">Rs. {Number(item.ratePerBox).toFixed(2)}</td>
                            <td className="py-2 text-right text-emerald-400 font-bold">Rs. {item.lineTotal.toFixed(2)}</td>
                            <td className="py-2 text-center">
                              <button
                                type="button"
                                onClick={() => handleRemoveClaimLine(idx)}
                                className="text-red-400 hover:text-red-300"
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
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Purchase Return / Claim History ({returnClaims.length})
                </h4>
                {returnClaims.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-6">No expiry claims recorded yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead>
                        <tr className="text-slate-400 border-b border-slate-800">
                          <th className="py-2 px-2">Claim #</th>
                          <th className="py-2 px-2">Date</th>
                          <th className="py-2 px-2">Company</th>
                          <th className="py-2 px-2">Items</th>
                          <th className="py-2 px-2 text-right">Debit Amount</th>
                          <th className="py-2 px-2 text-center">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800 font-mono">
                        {returnClaims.map((claim) => (
                          <tr key={claim._id} className="hover:bg-slate-800/40 font-sans">
                            <td className="py-2.5 px-2 font-mono font-bold text-rose-300">#{claim.claimNumber}</td>
                            <td className="py-2.5 px-2 text-slate-400">{new Date(claim.claimDate).toLocaleDateString()}</td>
                            <td className="py-2.5 px-2 text-slate-300">{claim.company?.name || '-'}</td>
                            <td className="py-2.5 px-2 text-right text-white">{claim.items?.length || 0}</td>
                            <td className="py-2.5 px-2 text-right font-bold text-emerald-400">Rs. {Number(claim.totalAmount || 0).toLocaleString()}</td>
                            <td className="py-2.5 px-2 text-center">
                              <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                claim.status === 'settled' ? 'bg-emerald-500/20 text-emerald-400' : claim.status === 'rejected' ? 'bg-red-500/20 text-red-400' : 'bg-amber-500/20 text-amber-300'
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
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">Claim Summary</h4>
                <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2 text-xs font-mono">
                  <div className="flex justify-between text-slate-400">
                    <span>Company:</span>
                    <span className="font-bold text-rose-300">{companies.find(c => c._id === returnCompanyId)?.name || '-'}</span>
                  </div>
                  <div className="flex justify-between text-slate-400">
                    <span>Items:</span>
                    <span className="font-bold text-white">{returnCart.length}</span>
                  </div>
                  <div className="flex justify-between text-base font-bold text-white border-t border-slate-800 pt-2">
                    <span>Total Debit Note:</span>
                    <span className="text-emerald-400">Rs. {claimGross.toFixed(2)}</span>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">Remarks / Claim Notes</label>
                  <textarea
                    rows="2"
                    value={claimNotes}
                    onChange={(e) => setClaimNotes(e.target.value)}
                    placeholder="e.g. Batch returned with expiry claim form..."
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl p-2.5 text-xs text-slate-200"
                  />
                </div>

                <button
                  type="button"
                  disabled={returnCart.length === 0}
                  onClick={handleSubmitPurchaseReturn}
                  className="w-full py-3 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-black rounded-xl text-xs transition shadow-lg shadow-rose-600/20 flex items-center justify-center gap-2"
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
        const collectible = (b) => (b.paymentMode === 'credit' ? (Number(b.creditAmount) || 0) : 0);
        const totalToCollect = selectedList.reduce((sum, b) => sum + collectible(b), 0);
        const totalBillAmount = selectedList.reduce((sum, b) => sum + (Number(b.netAmount) || 0), 0);

        return (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-6">
              {/* Invoice Picker */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <ClipboardList className="w-4 h-4 text-blue-400" /> Create Route Gate Pass (Dispatch Sheet)
                  </span>
                  <span className="font-mono text-slate-500">Open Invoices: {visibleInvoices.length}</span>
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">Select Delivery Boy / Rider</label>
                    <select
                      value={gpBoyId}
                      onChange={(e) => setGpBoyId(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                    >
                      <option value="">-- Choose Rider --</option>
                      {deliveryBoys.map(b => (
                        <option key={b._id} value={b._id}>{b.name} ({b.phone || b.username})</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">Route Area</label>
                    <select
                      value={gpRoute}
                      onChange={(e) => { setGpRoute(e.target.value); setSelectedInvoiceIds([]); }}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                    >
                      <option value="">-- Choose Route --</option>
                      {uniqueRoutes.map(r => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {visibleInvoices.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-8">
                    No pending/dispatched invoices{gpRoute ? ` for ${gpRoute}` : ''} right now. Create a sales invoice first from the Biller POS.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead>
                        <tr className="border-b border-slate-800 text-slate-400 font-semibold text-[11px]">
                          <th className="py-2.5 px-2">Include</th>
                          <th className="py-2.5 px-2">Invoice #</th>
                          <th className="py-2.5 px-2">Medical Store</th>
                          <th className="py-2.5 px-2 text-center">Payment</th>
                          <th className="py-2.5 px-2 text-right">Bill Amount</th>
                          <th className="py-2.5 px-2 text-right">Cash to Collect</th>
                          <th className="py-2.5 px-2 text-center">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/60 font-mono">
                        {visibleInvoices.map((b) => (
                          <tr
                            key={b._id}
                            className={`hover:bg-slate-800/40 cursor-pointer ${selectedInvoiceIds.includes(b._id) ? 'bg-blue-950/40' : ''}`}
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
                            <td className="py-2.5 px-2 text-teal-300 font-bold">#{b.invoiceNumber}</td>
                            <td className="py-2.5 px-2 font-sans">
                              <span className="font-semibold text-white">{b.customer?.storeName || 'Store'}</span>
                              <span className="block text-[10px] text-slate-500">{b.customer?.routeArea} • {b.customer?.phone || ''}</span>
                            </td>
                            <td className="py-2.5 px-2 text-center">
                              <span className={`px-1.5 py-0.5 rounded text-[10px] uppercase font-bold ${b.paymentMode === 'cash' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-purple-500/20 text-purple-300'}`}>
                                {b.paymentMode}
                              </span>
                            </td>
                            <td className="py-2.5 px-2 text-right font-bold text-white">Rs. {Number(b.netAmount || 0).toLocaleString()}</td>
                            <td className="py-2.5 px-2 text-right text-amber-300 font-bold">Rs. {collectible(b).toLocaleString()}</td>
                            <td className="py-2.5 px-2 text-center">
                              <span className="text-[10px] font-bold uppercase text-slate-400">{b.deliveryStatus}</span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Existing Sheets */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                  <Truck className="w-4 h-4 text-blue-400" /> Existing Gate Pass Sheets ({deliverySheets.length})
                </h4>
                {deliverySheets.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-6">No delivery sheets created yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead>
                        <tr className="text-slate-400 border-b border-slate-800">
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
                      <tbody className="divide-y divide-slate-800 font-mono">
                        {deliverySheets.map((s) => (
                          <tr key={s._id} className="hover:bg-slate-800/40 font-sans">
                            <td className="py-2.5 px-2 font-mono font-bold text-blue-300">#{s.sheetNumber}</td>
                            <td className="py-2.5 px-2 text-slate-400">{new Date(s.date).toLocaleDateString()}</td>
                            <td className="py-2.5 px-2 text-slate-300">{s.deliveryBoy?.name || '-'}</td>
                            <td className="py-2.5 px-2 text-slate-400">{s.routeArea}</td>
                            <td className="py-2.5 px-2 text-right font-bold text-white">{s.totalInvoicesCount}</td>
                            <td className="py-2.5 px-2 text-right text-amber-300">Rs. {Number(s.totalAmountToCollect || 0).toLocaleString()}</td>
                            <td className="py-2.5 px-2 text-right text-emerald-400">Rs. {Number(s.totalAmountCollected || 0).toLocaleString()}</td>
                            <td className="py-2.5 px-2 text-center">
                              <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                s.status === 'completed' ? 'bg-emerald-500/20 text-emerald-400' : s.status === 'partial' ? 'bg-amber-500/20 text-amber-300' : 'bg-blue-500/20 text-blue-300'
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
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">Gate Pass Summary</h4>
                <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2 text-xs font-mono">
                  <div className="flex justify-between text-slate-400">
                    <span>Selected Invoices:</span>
                    <span className="font-bold text-white">{selectedList.length}</span>
                  </div>
                  <div className="flex justify-between text-slate-400">
                    <span>Route:</span>
                    <span className="font-bold text-blue-300">{gpRoute || '-'}</span>
                  </div>
                  <div className="flex justify-between text-slate-400">
                    <span>Total Bill Value:</span>
                    <span className="font-bold text-white">Rs. {totalBillAmount.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between text-base font-bold text-white border-t border-slate-800 pt-2">
                    <span>Cash to Collect:</span>
                    <span className="text-amber-300">Rs. {totalToCollect.toLocaleString()}</span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={selectedInvoiceIds.length === 0}
                  onClick={handleCreateGatePass}
                  className="w-full py-3 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-black rounded-xl text-xs transition shadow-lg shadow-blue-600/20 flex items-center justify-center gap-2"
                >
                  <Truck className="w-4 h-4" /> Create Gate Pass & Mark Dispatched
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {damageBatch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-md p-6 space-y-4 shadow-2xl">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-red-400" /> Record Damaged / Leaked Stock
            </h3>
            <div className="text-xs text-slate-300 bg-slate-950 p-3 rounded-xl border border-slate-800 space-y-1">
              <p>Medicine: <strong className="text-teal-300">{damageBatch.medicine?.brandName}</strong></p>
              <p>Batch: <span className="font-mono text-white">{damageBatch.batchNumber}</span> | Available: <span className="font-mono text-amber-300">{damageBatch.totalBoxesAvailable} boxes</span></p>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">Damaged Boxes</label>
              <input
                type="number"
                min="1"
                step="1"
                max={damageBatch.totalBoxesAvailable}
                value={damageBoxes}
                onChange={(e) => setDamageBoxes(e.target.value)}
                placeholder="Whole boxes damaged / leaked"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">Reason / Notes</label>
              <select
                value={damageReason}
                onChange={(e) => setDamageReason(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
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
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleRecordDamage}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl text-xs shadow-lg shadow-red-600/30"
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
