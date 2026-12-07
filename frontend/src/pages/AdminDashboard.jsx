import ExpiryAlerts from '../components/ExpiryAlerts';
import FastBillingTerminal from './FastBillingTerminal';
import WarehouseDashboard from './WarehouseDashboard';
import DeliveryDashboard from './DeliveryDashboard';
import ProfitReport from '../components/ProfitReport';
import Returns from '../components/Returns';
import Operations from '../components/Operations';
import React, { useState, useEffect } from 'react';
import api from '../api/client';
import { 
  Building2, 
  TrendingUp, 
  DollarSign, 
  CreditCard, 
  Clock, 
  AlertTriangle, 
  Plus, 
  Users, 
  ShoppingBag, 
  Receipt, 
  FileText, 
  Boxes, 
  ShieldCheck, 
  CheckCircle2, 
  Phone, 
  BarChart3,
  Pill,
  Sparkles,
  ArrowRight,
  HelpCircle,
  Warehouse,
  Truck
} from 'lucide-react';

export default function AdminDashboard() {
  const [activeTab, setActiveTab] = useState('overview');
  const [summary, setSummary] = useState(null);
  const [dailySales, setDailySales] = useState(null);
  const [fastSlow, setFastSlow] = useState(null);
  const [agingData, setAgingData] = useState(null);
  const [companies, setCompanies] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [medicines, setMedicines] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState('');

  // Payment Form modal
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [paymentPending, setPaymentPending] = useState(false);
  const [initialStoreId, setInitialStoreId] = useState('');
  const [selectedPartyId, setSelectedPartyId] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('cash');
  const [payNotes, setPayNotes] = useState('');

  // New Company form
  const [compName, setCompName] = useState('');
  const [compCode, setCompCode] = useState('');
  const [compPhone, setCompPhone] = useState('');
  const [compAddress, setCompAddress] = useState('');
  const [compDays, setCompDays] = useState(30);

  // New Customer / Medical Store form
  const [storeName, setStoreName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [storePhone, setStorePhone] = useState('');
  const [storeAddress, setStoreAddress] = useState('');
  const [storeRoute, setStoreRoute] = useState('');
  const [storeLicense, setStoreLicense] = useState('');
  const [storeCreditLimit, setStoreCreditLimit] = useState(50000);
  const [storeCreditDays, setStoreCreditDays] = useState(15);

  // New Medicine form
  const [medBrand, setMedBrand] = useState('');
  const [medGeneric, setMedGeneric] = useState('');
  const [medCategory, setMedCategory] = useState('Tablets');
  const [medCompanyId, setMedCompanyId] = useState('');
  const [medBoxesPerCarton, setMedBoxesPerCarton] = useState(20);
  const [medCostBox, setMedCostBox] = useState('');
  const [medTpBox, setMedTpBox] = useState('');
  const [medMrpBox, setMedMrpBox] = useState('');
  const [medDiscount, setMedDiscount] = useState(10);
  const [medReorder, setMedReorder] = useState(30);
  const [medRack, setMedRack] = useState('Rack A-1');

  // New Expense form
  const [expTitle, setExpTitle] = useState('');
  const [expCategory, setExpCategory] = useState('petrol_fuel');
  const [expAmount, setExpAmount] = useState('');
  const [expPaidTo, setExpPaidTo] = useState('');

  useEffect(() => {
    fetchDashboardData();
  }, [activeTab]);

  const fetchDashboardData = async () => {
    setLoading(true);
    try {
      const [sumRes, salesRes, fsRes, ageRes, compRes, custRes, medRes, expRes] = await Promise.all([
        api.get('/reports/dashboard-summary'),
        api.get('/reports/daily-sales'),
        api.get('/reports/fast-slow-moving'),
        api.get('/ledgers/aging'),
        api.get('/companies'),
        api.get('/customers'),
        api.get('/medicines'),
        api.get('/expenses')
      ]);

      if (sumRes.data.success) setSummary(sumRes.data.data);
      if (salesRes.data.success) setDailySales(salesRes.data.data);
      if (fsRes.data.success) setFastSlow(fsRes.data.data);
      if (ageRes.data.success) setAgingData(ageRes.data.data);
      if (compRes.data.success) setCompanies(compRes.data.data);
      if (custRes.data.success) setCustomers(custRes.data.data);
      if (medRes.data.success) setMedicines(medRes.data.data);
      if (expRes.data.success) setExpenses(expRes.data.data.expenses || []);
    } catch (err) {
      setMsg(err.response?.data?.message || 'Dashboard could not load. Check the connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateCompany = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/companies', {
        name: compName,
        code: compCode,
        phone: compPhone,
        address: compAddress,
        paymentTermsDays: Number(compDays)
      });
      if (res.data.success) {
        setMsg('Company added successfully!');
        setCompName('');
        setCompCode('');
        setCompPhone('');
        setCompAddress('');
        fetchDashboardData();
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Error');
    }
  };

  const handleCreateCustomer = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/customers', {
        storeName,
        ownerName,
        phone: storePhone,
        address: storeAddress,
        routeArea: storeRoute,
        drugLicenseNo: storeLicense,
        creditLimit: Number(storeCreditLimit),
        creditDays: Number(storeCreditDays)
      });
      if (res.data.success) {
        setMsg('Medical Store added successfully!');
        setStoreName('');
        setOwnerName('');
        setStorePhone('');
        setStoreAddress('');
        setStoreRoute('');
        setStoreLicense('');
        fetchDashboardData();
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Error');
    }
  };

  const handleCreateMedicine = async (e) => {
    e.preventDefault();
    if (!medCompanyId) {
      alert('Please select a pharma company');
      return;
    }
    try {
      const res = await api.post('/medicines', {
        brandName: medBrand,
        genericFormula: medGeneric,
        category: medCategory,
        company: medCompanyId,
        packaging: {
          boxesPerCarton: Number(medBoxesPerCarton) || 20,
          unitLabel: medCategory
        },
        pricing: {
          costPerBox: Number(medCostBox) || 0,
          tpPerBox: Number(medTpBox) || 0,
          mrpPerBox: Number(medMrpBox) || 0,
          defaultTradeDiscount: Number(medDiscount) || 0
        },
        reorderLevelBoxes: Number(medReorder) || 20,
        storageLocation: medRack
      });
      if (res.data.success) {
        setMsg(`Medicine "${medBrand}" added successfully!`);
        setMedBrand('');
        setMedGeneric('');
        setMedCostBox('');
        setMedTpBox('');
        setMedMrpBox('');
        fetchDashboardData();
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to add medicine');
    }
  };

  const handleCreateExpense = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/expenses', {
        title: expTitle,
        category: expCategory,
        amount: Number(expAmount),
        paidTo: expPaidTo
      });
      if (res.data.success) {
        setMsg('Expense recorded successfully!');
        setExpTitle('');
        setExpAmount('');
        setExpPaidTo('');
        fetchDashboardData();
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Error');
    }
  };

  const handleRecordPayment = async (e) => {
    e.preventDefault();
    if (paymentPending) return;
    setPaymentPending(true);
    try {
      await api.post('/ledgers/customer-payment', {
        customerId: selectedPartyId,
        amount: Number(payAmount),
        paymentMethod: payMethod,
        description: payNotes
      });

      setMsg('Payment transaction posted to ledger successfully!');
      setShowPaymentModal(false);
      setPayAmount('');
      setPayNotes('');
      fetchDashboardData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to record payment');
    }
  };

  return (
    <div className="space-y-6">
      
      <nav aria-label="Workspace sections" className="flex flex-wrap gap-2 rounded-2xl border border-slate-800 bg-slate-900 p-2">
        {[
          ['overview', 'Overview'],
          ['master_company', 'Companies'],
          ['master_medicine', 'Medicines'],
          ['master_store', 'Medical Stores'],
          ['purchases', 'Purchases'],
          ['inventory', 'Stock & Reorder'],
          ['expiry', 'Expiry Alerts'],
          ['warehouse', 'Stock Adjustments & Dispatch'],
          ['sales', 'Sales & Invoices'],
          ['billing', 'Fast Billing'],
          ['delivery', 'Delivery & Collections'],
          ['returns', 'Returns & Claims'],
          ['statements', 'Party Statements'],
          ['aging', 'Credit Aging'],
          ['expenses', 'Expenses'],
          ['fast_slow', 'Stock Movement'],
          ['profit', 'Profit & Loss']
        ].map(([key, label]) => (
          <button key={key} type="button" aria-pressed={activeTab === key}
            onClick={() => { setInitialStoreId(''); setActiveTab(key); }}
            className={`rounded-xl px-4 py-2 text-sm font-medium ${activeTab === key ? 'bg-purple-600 text-white' : 'text-slate-300 hover:bg-slate-800'}`}>
            {label}
          </button>
        ))}
      </nav>

      {['inventory', 'purchases', 'sales', 'statements'].includes(activeTab) && <Operations key={activeTab} mode={activeTab} initialStoreId={activeTab === 'sales' ? initialStoreId : ''} companies={companies} customers={customers} medicines={medicines} onSaved={fetchDashboardData} />}
      {activeTab === 'billing' && <FastBillingTerminal />}
      {activeTab === 'warehouse' && <WarehouseDashboard />}
      {activeTab === 'expiry' && <ExpiryAlerts />}
      {activeTab === 'delivery' && <DeliveryDashboard />}
      {activeTab === 'returns' && <Returns customers={customers} companies={companies} onSaved={fetchDashboardData} />}
      {activeTab === 'profit' && <ProfitReport />}

      {msg && (
        <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-xs text-emerald-400 font-medium flex items-center justify-between">
          <span className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4" /> {msg}</span>
          <button onClick={() => setMsg('')} className="text-slate-400 hover:text-white">✕</button>
        </div>
      )}

      {/* TAB 1: EXECUTIVE OVERVIEW */}
      {activeTab === 'overview' && summary && (summary.nearExpiryCount > 0 || summary.expiredCount > 0) && (
        <button type="button" onClick={() => setActiveTab('expiry')}
          className="flex w-full items-center gap-3 rounded-xl border border-amber-500/40 bg-amber-950/40 p-4 text-left text-amber-200">
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <span>{summary.expiredCount} expired batches and {summary.nearExpiryCount} expiring within 30 days. View expiry dates.</span>
        </button>
      )}

      {activeTab === 'overview' && summary && (
        <div className="space-y-6">

          {/* 🌟 STEP-BY-STEP QUICK START GUIDE BANNER */}
          <div className="bg-gradient-to-r from-purple-950/70 via-slate-900 to-indigo-950/70 border border-purple-800/40 rounded-3xl p-6 shadow-2xl relative overflow-hidden">
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 mb-4">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-2xl bg-purple-600/30 border border-purple-500/40 flex items-center justify-center text-purple-300">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-black text-white flex items-center gap-2">
                    🚀 Kaam Shuru Karne Ka Asaan Tareeqa (Step-by-Step Guide)
                  </h2>
                  <p className="text-xs text-slate-300">
                    Naya business setup karne ke liye yeh 5 asaan steps follow karein:
                  </p>
                </div>
              </div>
              <span className="px-3 py-1 rounded-full text-[11px] font-bold bg-purple-500/20 text-purple-300 border border-purple-500/40">
                Setup Wizard Active
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-2">
              <button
                onClick={() => setActiveTab('master_company')}
                className="bg-slate-950/80 hover:bg-amber-950/40 border border-slate-800 hover:border-amber-600/50 p-3.5 rounded-2xl text-left transition group"
              >
                <div className="flex items-center justify-between text-amber-400 font-bold text-xs mb-1">
                  <span>Step 1</span>
                  <Building2 className="w-4 h-4" />
                </div>
                <p className="text-xs font-bold text-white group-hover:text-amber-300">1. Pharma Company</p>
                <p className="text-[10px] text-slate-400 mt-0.5">GSK, Getz, Searle register karein ({companies.length})</p>
              </button>

              <button
                onClick={() => setActiveTab('master_medicine')}
                className="bg-slate-950/80 hover:bg-cyan-950/40 border border-slate-800 hover:border-cyan-600/50 p-3.5 rounded-2xl text-left transition group"
              >
                <div className="flex items-center justify-between text-cyan-400 font-bold text-xs mb-1">
                  <span>Step 2</span>
                  <Pill className="w-4 h-4" />
                </div>
                <p className="text-xs font-bold text-white group-hover:text-cyan-300">2. Medicine Master</p>
                <p className="text-[10px] text-slate-400 mt-0.5">Panadol, Augmentin etc add karein ({medicines.length})</p>
              </button>

              <button
                onClick={() => setActiveTab('master_store')}
                className="bg-slate-950/80 hover:bg-emerald-950/40 border border-slate-800 hover:border-emerald-600/50 p-3.5 rounded-2xl text-left transition group"
              >
                <div className="flex items-center justify-between text-emerald-400 font-bold text-xs mb-1">
                  <span>Step 3</span>
                  <ShoppingBag className="w-4 h-4" />
                </div>
                <p className="text-xs font-bold text-white group-hover:text-emerald-300">3. Medical Store</p>
                <p className="text-[10px] text-slate-400 mt-0.5">Pharmacies & routes register karein ({customers.length})</p>
              </button>

              <button type="button" onClick={() => setActiveTab('purchases')}
                className="bg-slate-950/80 hover:bg-amber-950/40 border border-slate-800 hover:border-amber-600/50 p-3.5 rounded-2xl text-left transition group"
              >
                <div className="flex items-center justify-between text-amber-400 font-bold text-xs mb-1">
                  <span>Step 4</span>
                  <Warehouse className="w-4 h-4" />
                </div>
                <p className="text-xs font-bold text-white group-hover:text-amber-300">4. Inward Stock ↗</p>
                <p className="text-[10px] text-slate-400 mt-0.5">Purchases mein batch enter karein</p>
              </button>

              <button type="button" onClick={() => setActiveTab('billing')}
                className="bg-slate-950/80 hover:bg-emerald-950/40 border border-slate-800 hover:border-emerald-600/50 p-3.5 rounded-2xl text-left transition group"
              >
                <div className="flex items-center justify-between text-emerald-400 font-bold text-xs mb-1">
                  <span>Step 5</span>
                  <Receipt className="w-4 h-4" />
                </div>
                <p className="text-xs font-bold text-white group-hover:text-emerald-300">5. Start Billing ↗</p>
                <p className="text-[10px] text-slate-400 mt-0.5">Fast Billing par invoice print karein</p>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl">
              <span className="text-xs font-bold uppercase text-slate-400 flex items-center justify-between">
                Today Sales <TrendingUp className="w-4 h-4 text-teal-400" />
              </span>
              <p className="text-2xl font-black text-white font-mono mt-1">
                Rs. {summary.todaySales?.toLocaleString()}
              </p>
              <p className="text-xs text-slate-400 mt-1">{summary.todayInvoicesCount} wholesale bills</p>
            </div>

            <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl">
              <span className="text-xs font-bold uppercase text-emerald-400 flex items-center justify-between">
                Today Net Profit <DollarSign className="w-4 h-4 text-emerald-400" />
              </span>
              <p className="text-2xl font-black text-emerald-400 font-mono mt-1">
                Rs. {summary.todayProfit?.toLocaleString()}
              </p>
              <p className="text-xs text-slate-400 mt-1">
                Margin: {summary.todaySales > 0 ? ((summary.todayProfit / summary.todaySales) * 100).toFixed(1) : 0}%
              </p>
            </div>

            <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl">
              <span className="text-xs font-bold uppercase text-amber-400 flex items-center justify-between">
                Market Receivables <CreditCard className="w-4 h-4 text-amber-400" />
              </span>
              <p className="text-2xl font-black text-amber-300 font-mono mt-1">
                Rs. {summary.totalReceivables?.toLocaleString()}
              </p>
              <p className="text-xs text-slate-400 mt-1">Total pending store khata</p>
            </div>

            <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl">
              <span className="text-xs font-bold uppercase text-blue-400 flex items-center justify-between">
                Stock Valuation <Boxes className="w-4 h-4 text-blue-400" />
              </span>
              <p className="text-2xl font-black text-blue-300 font-mono mt-1">
                Rs. {summary.totalInventoryValue?.toLocaleString()}
              </p>
              <p className="text-xs text-slate-400 mt-1">{summary.totalInventoryBoxes?.toLocaleString()} whole boxes in godown</p>
            </div>
          </div>

          {dailySales && (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-teal-400" /> Recent Sales Invoices & Profit Margins
                </h3>
                <span className="text-xs font-mono text-emerald-400 font-bold">
                  Total Profit: Rs. {dailySales.summary?.totalProfit?.toLocaleString()} ({dailySales.summary?.profitMargin})
                </span>
              </div>

              {dailySales.bills?.length === 0 ? (
                <div className="text-center py-8 text-slate-500 text-xs">
                  No sales invoices generated yet. Use Fast Billing to start creating wholesale bills.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left font-mono">
                    <thead>
                      <tr className="text-slate-400 border-b border-slate-800">
                        <th className="py-2.5 px-3">Invoice #</th>
                        <th className="py-2.5 px-3">Medical Store</th>
                        <th className="py-2.5 px-3">Date</th>
                        <th className="py-2.5 px-3 text-right">Gross Total</th>
                        <th className="py-2.5 px-3 text-right">Discount</th>
                        <th className="py-2.5 px-3 text-right">Net Bill</th>
                        <th className="py-2.5 px-3 text-right">Est. Profit</th>
                        <th className="py-2.5 px-3 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {dailySales.bills?.slice(0, 10).map((bill) => (
                        <tr key={bill._id} className="hover:bg-slate-800/40">
                          <td className="py-2.5 px-3 text-teal-300 font-bold">#{bill.invoiceNumber}</td>
                          <td className="py-2.5 px-3 font-sans font-medium text-white">{bill.customer?.storeName}</td>
                          <td className="py-2.5 px-3 text-slate-400">{new Date(bill.invoiceDate).toLocaleDateString()}</td>
                          <td className="py-2.5 px-3 text-right text-slate-400">Rs. {bill.grossAmount?.toLocaleString()}</td>
                          <td className="py-2.5 px-3 text-right text-emerald-400">- Rs. {bill.totalDiscountAmount?.toLocaleString()}</td>
                          <td className="py-2.5 px-3 text-right font-bold text-white">Rs. {bill.netAmount?.toLocaleString()}</td>
                          <td className="py-2.5 px-3 text-right font-bold text-emerald-400">Rs. {bill.totalProfit?.toFixed(2)}</td>
                          <td className="py-2.5 px-3 text-center font-sans">
                            <span className={`px-2 py-0.5 rounded text-[10px] uppercase font-bold ${
                              bill.deliveryStatus === 'delivered' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-amber-500/20 text-amber-300'
                            }`}>
                              {bill.deliveryStatus}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: MEDICINES MASTER */}
      {activeTab === 'master_medicine' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-1.5">
              <Plus className="w-4 h-4" /> Add New Medicine / Product
            </h3>
            <form onSubmit={handleCreateMedicine} className="space-y-3">
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Brand Name</label>
                <input
                  type="text"
                  required
                  value={medBrand}
                  onChange={(e) => setMedBrand(e.target.value)}
                  placeholder="e.g. Panadol 500mg, Augmentin 625mg"
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-xs text-white"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Generic Formula</label>
                <input
                  type="text"
                  required
                  value={medGeneric}
                  onChange={(e) => setMedGeneric(e.target.value)}
                  placeholder="e.g. Paracetamol 500mg"
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-xs text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Category</label>
                  <select
                    value={medCategory}
                    onChange={(e) => setMedCategory(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-xs text-white"
                  >
                    <option value="Tablets">Tablets</option>
                    <option value="Capsules">Capsules</option>
                    <option value="Syrups & Suspensions">Syrups & Suspensions</option>
                    <option value="Injections">Injections</option>
                    <option value="Drops">Drops</option>
                    <option value="Ointments & Creams">Ointments & Creams</option>
                    <option value="Inhalers & Sprays">Inhalers & Sprays</option>
                    <option value="Sachets">Sachets</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Manufacturer</label>
                  <select
                    required
                    value={medCompanyId}
                    onChange={(e) => setMedCompanyId(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-xs text-white"
                  >
                    <option value="">-- Choose Company --</option>
                    {companies.map(c => <option key={c._id} value={c._id}>{c.name}</option>)}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Cost / Box (Rs)</label>
                  <input
                    type="number"
                    required
                    value={medCostBox}
                    onChange={(e) => setMedCostBox(e.target.value)}
                    placeholder="88"
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-xs font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-emerald-400 uppercase mb-1">TP / Box (Rs)</label>
                  <input
                    type="number"
                    required
                    value={medTpBox}
                    onChange={(e) => setMedTpBox(e.target.value)}
                    placeholder="110"
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-xs font-mono text-emerald-300"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">MRP / Box (Rs)</label>
                  <input
                    type="number"
                    value={medMrpBox}
                    onChange={(e) => setMedMrpBox(e.target.value)}
                    placeholder="150"
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-xs font-mono text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[9px] font-bold text-slate-400 uppercase mb-1">Boxes/Carton</label>
                  <input
                    type="number"
                    value={medBoxesPerCarton}
                    onChange={(e) => setMedBoxesPerCarton(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-xs font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-[9px] font-bold text-slate-400 uppercase mb-1">Trade Disc %</label>
                  <input
                    type="number"
                    value={medDiscount}
                    onChange={(e) => setMedDiscount(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-xs font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-[9px] font-bold text-slate-400 uppercase mb-1">Reorder Box</label>
                  <input
                    type="number"
                    value={medReorder}
                    onChange={(e) => setMedReorder(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-xs font-mono text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Warehouse Rack / Shelf</label>
                <input
                  type="text"
                  value={medRack}
                  onChange={(e) => setMedRack(e.target.value)}
                  placeholder="e.g. Rack A-1"
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-xs text-white"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 bg-cyan-600 hover:bg-cyan-700 text-white font-bold rounded-xl text-xs shadow-lg shadow-cyan-600/20"
              >
                Register Medicine Master
              </button>
            </form>
          </div>

          <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Registered Products / Medicines ({medicines.length})
            </h3>
            {medicines.length === 0 ? (
              <div className="text-center py-10 text-slate-500 text-xs">
                No medicines registered yet. Use the form on the left to add your first medicine.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="text-slate-400 border-b border-slate-800 font-semibold">
                      <th className="py-2.5 px-3">Brand Name</th>
                      <th className="py-2.5 px-3">Generic Formula</th>
                      <th className="py-2.5 px-3">Company</th>
                      <th className="py-2.5 px-3 text-right">Cost / Box</th>
                      <th className="py-2.5 px-3 text-right">TP / Box</th>
                      <th className="py-2.5 px-3 text-right">MRP</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 font-mono">
                    {medicines.map((m) => (
                      <tr key={m._id} className="hover:bg-slate-800/40 font-sans">
                        <td className="py-3 px-3 font-semibold text-white">
                          {m.brandName}
                          <span className="block text-[10px] text-slate-500 font-mono">{m.category} • 1 Ctn = {m.packaging?.boxesPerCarton || 20} Boxes</span>
                        </td>
                        <td className="py-3 px-3 text-slate-400 text-xs">{m.genericFormula}</td>
                        <td className="py-3 px-3 text-teal-300 text-xs">{m.company?.name || '-'}</td>
                        <td className="py-3 px-3 text-right font-mono text-slate-400">Rs. {m.pricing?.costPerBox}</td>
                        <td className="py-3 px-3 text-right font-mono font-bold text-emerald-400">Rs. {m.pricing?.tpPerBox}</td>
                        <td className="py-3 px-3 text-right font-mono text-slate-300">Rs. {m.pricing?.mrpPerBox}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: COMPANIES MASTER */}
      {activeTab === 'master_company' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">Add Pharma Manufacturer</h3>
            <form onSubmit={handleCreateCompany} className="space-y-3">
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Company Name</label>
                <input
                  type="text"
                  required
                  value={compName}
                  onChange={(e) => setCompName(e.target.value)}
                  placeholder="e.g. GlaxoSmithKline (GSK), Getz Pharma"
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Code</label>
                <input
                  type="text"
                  value={compCode}
                  onChange={(e) => setCompCode(e.target.value)}
                  placeholder="GSK"
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Phone</label>
                <input
                  type="text"
                  value={compPhone}
                  onChange={(e) => setCompPhone(e.target.value)}
                  placeholder="021-35060000"
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Payment Terms (Days)</label>
                <input
                  type="number"
                  value={compDays}
                  onChange={(e) => setCompDays(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-xs font-mono text-white"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Address</label>
                <input
                  type="text"
                  value={compAddress}
                  onChange={(e) => setCompAddress(e.target.value)}
                  placeholder="e.g. S.I.T.E Area, Karachi"
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-xs text-white"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl text-xs shadow-lg shadow-amber-600/20"
              >
                Add Pharma Company
              </button>
            </form>
          </div>

          <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Pharma Manufacturers ({companies.length})
            </h3>
            {companies.length === 0 ? (
              <div className="text-center py-10 text-slate-500 text-xs">
                No companies registered yet. Add pharma companies (e.g. GSK, Getz, Searle) using the form.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="text-slate-400 border-b border-slate-800 font-semibold">
                      <th className="py-2.5 px-3">Company Name</th>
                      <th className="py-2.5 px-3">Code</th>
                      <th className="py-2.5 px-3">Contact</th>
                      <th className="py-2.5 px-3 text-right">Payable Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 font-mono">
                    {companies.map((c) => (
                      <tr key={c._id} className="hover:bg-slate-800/40 font-sans">
                        <td className="py-3 px-3 font-semibold text-white">{c.name}</td>
                        <td className="py-3 px-3 font-mono text-teal-300">{c.code}</td>
                        <td className="py-3 px-3 text-slate-400 text-xs">{c.phone || '-'}</td>
                        <td className="py-3 px-3 text-right font-mono font-bold text-red-400">
                          Rs. {c.currentBalance?.toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: MEDICAL STORES MASTER */}
      {activeTab === 'master_store' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">Add New Medical Store</h3>
            <form onSubmit={handleCreateCustomer} className="space-y-3">
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Store Name</label>
                <input
                  type="text"
                  required
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  placeholder="e.g. Al-Shifa Pharmacy"
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Owner Name</label>
                <input
                  type="text"
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  placeholder="e.g. Asif Farooqi"
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Phone Number</label>
                <input
                  type="text"
                  required
                  value={storePhone}
                  onChange={(e) => setStorePhone(e.target.value)}
                  placeholder="0300-1234567"
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Route / Area Tagging</label>
                <input
                  type="text"
                  required
                  value={storeRoute}
                  onChange={(e) => setStoreRoute(e.target.value)}
                  placeholder="e.g. Saddar Route, Gulshan Route"
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Drug License #</label>
                <input
                  type="text"
                  value={storeLicense}
                  onChange={(e) => setStoreLicense(e.target.value)}
                  placeholder="DL-KHI-2024"
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-xs text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Credit Limit</label>
                  <input
                    type="number"
                    value={storeCreditLimit}
                    onChange={(e) => setStoreCreditLimit(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-xs font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Credit Days</label>
                  <input
                    type="number"
                    value={storeCreditDays}
                    onChange={(e) => setStoreCreditDays(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-xs font-mono text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Address</label>
                <input
                  type="text"
                  required
                  value={storeAddress}
                  onChange={(e) => setStoreAddress(e.target.value)}
                  placeholder="Shop #, Street, City"
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-xs text-white"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs shadow-lg shadow-emerald-600/20"
              >
                Register Medical Store
              </button>
            </form>
          </div>

          <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Registered Medical Stores ({customers.length})
            </h3>
            {customers.length === 0 ? (
              <div className="text-center py-10 text-slate-500 text-xs">
                No medical stores registered yet. Register medical stores to start billing.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="text-slate-400 border-b border-slate-800 font-semibold">
                      <th className="py-2.5 px-3">Store Name</th>
                      <th className="py-2.5 px-3">Route</th>
                      <th className="py-2.5 px-3 text-right">Current Udhaar</th>
                      <th className="py-2.5 px-3 text-right">Credit Limit</th>
                      <th className="py-2.5 px-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 font-mono">
                    {customers.map((c) => (
                      <tr key={c._id} className="hover:bg-slate-800/40 font-sans">
                        <td className="py-3 px-3 font-semibold text-white">
                          {c.storeName}
                          <span className="block text-[10px] text-slate-500">{c.phone}</span>
                        </td>
                        <td className="py-3 px-3 text-slate-300">{c.routeArea}</td>
                        <td className="py-3 px-3 text-right font-mono font-bold text-amber-300">
                          Rs. {c.currentBalance?.toLocaleString()}
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-emerald-400">
                          Rs. {c.creditLimit?.toLocaleString()} ({c.creditDays}d)
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex flex-wrap gap-3">
                            <button type="button" className="text-teal-300 hover:underline"
                              onClick={() => { setInitialStoreId(c._id); setActiveTab('sales'); }}>
                              New invoice
                            </button>
                            <button type="button" className="text-purple-300 hover:underline"
                              onClick={() => { setSelectedPartyId(c._id); setShowPaymentModal(true); }}>
                              Receive payment
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: AGING & UDHAAR REPORT */}
      {activeTab === 'aging' && agingData && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl">
              <span className="text-xs font-bold text-slate-400 uppercase">Total Receivables</span>
              <p className="text-xl font-black text-white font-mono mt-1">
                Rs. {agingData.totals?.totalReceivable?.toLocaleString()}
              </p>
            </div>
            <div className="bg-emerald-950/30 border border-emerald-800/40 p-4 rounded-2xl">
              <span className="text-xs font-bold text-emerald-400 uppercase">1–15 Days</span>
              <p className="text-xl font-black text-emerald-300 font-mono mt-1">
                Rs. {agingData.totals?.days0to15?.toLocaleString()}
              </p>
            </div>
            <div className="bg-amber-950/30 border border-amber-800/40 p-4 rounded-2xl">
              <span className="text-xs font-bold text-amber-400 uppercase">16–30 Days</span>
              <p className="text-xl font-black text-amber-300 font-mono mt-1">
                Rs. {agingData.totals?.days16to30?.toLocaleString()}
              </p>
            </div>
            <div className="bg-red-950/30 border border-red-800/40 p-4 rounded-2xl">
              <span className="text-xs font-bold text-red-400 uppercase">30+ Days (Overdue)</span>
              <p className="text-xl font-black text-red-400 font-mono mt-1">
                Rs. {agingData.totals?.days30Plus?.toLocaleString()}
              </p>
            </div>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Customer Recovery Aging List
              </h3>
              <button
                onClick={() => {
                  setSelectedPartyId('');
                  setShowPaymentModal(true);
                }}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-md"
              >
                <Plus className="w-3.5 h-3.5" /> Record Payment Receipt
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="text-slate-400 border-b border-slate-800">
                    <th className="py-2.5 px-3">Medical Store Name</th>
                    <th className="py-2.5 px-3">Route Area</th>
                    <th className="py-2.5 px-3">Phone</th>
                    <th className="py-2.5 px-3 text-right">Total Balance</th>
                    <th className="py-2.5 px-3 text-right">0–15 Days</th>
                    <th className="py-2.5 px-3 text-right">16–30 Days</th>
                    <th className="py-2.5 px-3 text-right">30+ Days</th>
                    <th className="py-2.5 px-3 text-center">Risk Level</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-mono">
                  {agingData.customers?.map((c) => (
                    <tr key={c.customerId} className="hover:bg-slate-800/40 font-sans">
                      <td className="py-3 px-3 font-semibold text-white">
                        {c.storeName}
                        <span className="block text-[10px] text-slate-500 font-normal">Prop: {c.ownerName}</span>
                      </td>
                      <td className="py-3 px-3 text-slate-300 text-xs">{c.routeArea}</td>
                      <td className="py-3 px-3 text-slate-400 font-mono text-xs">{c.phone}</td>
                      <td className="py-3 px-3 text-right font-mono font-bold text-white text-sm">
                        Rs. {c.totalBalance?.toLocaleString()}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-emerald-400">Rs. {c.days0to15?.toLocaleString()}</td>
                      <td className="py-3 px-3 text-right font-mono text-amber-300">Rs. {c.days16to30?.toLocaleString()}</td>
                      <td className="py-3 px-3 text-right font-mono font-bold text-red-400">
                        Rs. {c.days30Plus?.toLocaleString()}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          c.riskLevel === 'HIGH'
                            ? 'bg-red-600 text-white'
                            : c.riskLevel === 'MEDIUM'
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                            : 'bg-emerald-500/20 text-emerald-400'
                        }`}>
                          {c.riskLevel}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: FAST VS SLOW */}
      {activeTab === 'fast_slow' && fastSlow && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-teal-400 flex items-center gap-2">
              <TrendingUp className="w-4 h-4" /> Top Fast Moving Medicines
            </h3>
            {fastSlow.fastMoving?.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">No sales history yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left font-mono">
                  <thead>
                    <tr className="text-slate-400 border-b border-slate-800">
                      <th className="py-2">Medicine</th>
                      <th className="py-2 text-right">Sold Boxes</th>
                      <th className="py-2 text-right">Revenue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {fastSlow.fastMoving?.map((item, idx) => (
                      <tr key={idx}>
                        <td className="py-2.5 font-sans font-medium text-white">{item.medicine?.brandName || 'Medicine'}</td>
                        <td className="py-2.5 text-right text-emerald-400 font-bold">{item.totalBoxesSold} boxes</td>
                        <td className="py-2.5 text-right text-white">Rs. {item.totalRevenue?.toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-amber-400 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4" /> Slow Moving Stock Radar
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left font-mono">
                <thead>
                  <tr className="text-slate-400 border-b border-slate-800">
                    <th className="py-2">Medicine</th>
                    <th className="py-2">Company</th>
                    <th className="py-2 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {fastSlow.slowMoving?.map((med) => (
                    <tr key={med._id}>
                      <td className="py-2.5 font-sans font-medium text-white">{med.brandName}</td>
                      <td className="py-2.5 text-slate-400">{med.company?.name || '-'}</td>
                      <td className="py-2.5 text-center font-sans">
                        <span className="px-2 py-0.5 rounded bg-amber-500/10 text-amber-300 text-[10px] border border-amber-500/30">
                          Low Velocity
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 7: EXPENSES */}
      {activeTab === 'expenses' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">Record Daily Office Expense</h3>
            <form onSubmit={handleCreateExpense} className="space-y-3">
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Expense Title</label>
                <input
                  type="text"
                  required
                  value={expTitle}
                  onChange={(e) => setExpTitle(e.target.value)}
                  placeholder="e.g. Delivery Bike Petrol"
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Category</label>
                <select
                  value={expCategory}
                  onChange={(e) => setExpCategory(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-xs text-white"
                >
                  <option value="petrol_fuel">Delivery Bike Fuel / Petrol</option>
                  <option value="tea_refreshment">Office Tea & Snacks</option>
                  <option value="packaging_cartons">Cartons & Bubble Wrap</option>
                  <option value="office_rent">Godown / Office Rent</option>
                  <option value="staff_salary">Staff Salary / Wages</option>
                  <option value="miscellaneous">Miscellaneous</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Amount (Rs.)</label>
                <input
                  type="number"
                  required
                  value={expAmount}
                  onChange={(e) => setExpAmount(e.target.value)}
                  placeholder="Rs. 500"
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-xs font-mono text-white"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Paid To</label>
                <input
                  type="text"
                  value={expPaidTo}
                  onChange={(e) => setExpPaidTo(e.target.value)}
                  placeholder="e.g. PSO Pump"
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-xs text-white"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs shadow-lg shadow-indigo-600/20"
              >
                Save Expense
              </button>
            </form>
          </div>

          <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Daily Expense Book & Cash Outflow
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left font-mono">
                <thead>
                  <tr className="text-slate-400 border-b border-slate-800">
                    <th className="py-2.5 px-3">Title</th>
                    <th className="py-2.5 px-3">Category</th>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {expenses.map((e) => (
                    <tr key={e._id} className="hover:bg-slate-800/40">
                      <td className="py-3 px-3 font-sans font-medium text-white">{e.title}</td>
                      <td className="py-3 px-3 text-slate-400 text-xs font-sans capitalize">{e.category?.replace('_', ' ')}</td>
                      <td className="py-3 px-3 text-slate-400">{new Date(e.date).toLocaleDateString()}</td>
                      <td className="py-3 px-3 text-right font-bold text-red-400">Rs. {e.amount?.toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Payment Receipt / Voucher Modal */}
      {showPaymentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-md p-6 space-y-4 shadow-2xl">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-emerald-400" /> Receive Customer Payment (Khata)
            </h3>

            <form onSubmit={handleRecordPayment} className="space-y-3">
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Select Medical Store</label>
                <select
                  required
                  value={selectedPartyId}
                  onChange={(e) => setSelectedPartyId(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                >
                  <option value="">-- Choose Store --</option>
                  {customers.map(c => <option key={c._id} value={c._id}>{c.storeName} (Bal: Rs. {c.currentBalance?.toLocaleString()})</option>)}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Payment Amount (Rs.)</label>
                <input
                  type="number"
                  required
                  min="0.01"
                  step="0.01"
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  placeholder="Rs. 10,000"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-white"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Payment Mode</label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                >
                  <option value="cash">Cash Collection</option>
                  <option value="cheque">Cheque</option>
                  <option value="bank_transfer">Online Bank Transfer</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Notes / Voucher Reference</label>
                <input
                  type="text"
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  placeholder="e.g. Bank Al-Habib Cheque #88192"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowPaymentModal(false)}
                  disabled={paymentPending}
                  className="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={paymentPending}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs shadow-lg shadow-emerald-600/20"
                >
                  {paymentPending ? 'Posting payment…' : 'Post Payment to Ledger'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
