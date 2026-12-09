import HomeView from './HomeView';
import WorkspaceLayout from '../components/WorkspaceLayout';
import {
  LayoutDashboard, RotateCcw, Store, BookOpen, Upload, Settings, ClipboardList,
  Wallet, Search, Database
} from 'lucide-react';
import AuditLog from '../components/AuditLog';
import StaffAccounts from '../components/StaffAccounts';
import BusinessSettings from '../components/BusinessSettings';
import Backups from '../components/Backups';
import DataImport from '../components/DataImport';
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
  Warehouse,
  Truck
} from 'lucide-react';

const homeNav = { key: 'overview', label: 'Home Overview', icon: LayoutDashboard };

const navGroups = [
  {
    key: 'counter',
    label: 'Counter',
    icon: Receipt,
    items: [
      { key: 'billing', label: 'New Invoice', shortcut: 'F2', icon: Receipt },
      { key: 'payments', label: 'Receive Payment', shortcut: 'F4', icon: Wallet },
      { key: 'purchases', label: 'New Purchase', shortcut: 'F3', icon: ShoppingBag },
      { key: 'sales', label: 'Sales & Invoices', icon: FileText },
      { key: 'returns', label: 'Returns & Claims', icon: RotateCcw },
      { key: 'statements', label: 'Party Statements', icon: BookOpen },
    ],
  },
  {
    key: 'stock',
    label: 'Stock & Dispatch',
    icon: Boxes,
    items: [
      { key: 'inventory', label: 'Stock Search', shortcut: 'F5', icon: Search },
      { key: 'expiry', label: 'Expiry & Alerts', icon: Clock },
      { key: 'warehouse', label: 'Warehouse', icon: Warehouse },
      { key: 'delivery', label: 'Delivery Sheets', icon: Truck },
      { key: 'fast_slow', label: 'Stock Movement', icon: BarChart3 },
    ],
  },
  {
    key: 'masters',
    label: 'Parties & Masters',
    icon: Building2,
    items: [
      { key: 'master_store', label: 'Medical Stores', icon: Store },
      { key: 'master_company', label: 'Companies', icon: Building2 },
      { key: 'master_medicine', label: 'Medicines', icon: Pill },
    ],
  },
  {
    key: 'accounts',
    label: 'Accounts & Reports',
    icon: Wallet,
    items: [
      { key: 'aging', label: 'Credit Aging', icon: CreditCard },
      { key: 'expenses', label: 'Expenses', icon: DollarSign },
      { key: 'profit', label: 'Profit Reports', icon: TrendingUp },
    ],
  },
  {
    key: 'system',
    label: 'System',
    icon: Settings,
    items: [
      { key: 'users', label: 'Staff Accounts', icon: Users },
      { key: 'import', label: 'Import Data', icon: Upload },
      { key: 'backups', label: 'Backups', icon: Database },
      { key: 'audit', label: 'Audit Log', icon: ClipboardList },
      { key: 'settings', label: 'Business Settings', icon: Settings },
    ],
  },
];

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
  const [formError, setFormError] = useState('');
  const [loadError, setLoadError] = useState('');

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

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'F2') {
        e.preventDefault();
        setActiveTab('billing');
      } else if (e.key === 'F3') {
        e.preventDefault();
        setActiveTab('purchases');
      } else if (e.key === 'F4') {
        e.preventDefault();
        setSelectedPartyId((prev) => prev || customers[0]?._id || '');
        setShowPaymentModal(true);
      } else if (e.key === 'F5') {
        e.preventDefault();
        setActiveTab('inventory');
      } else if (e.key === 'Escape' && !showPaymentModal && activeTab !== 'overview') {
        setActiveTab('overview');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab, showPaymentModal, customers]);

  const fetchDashboardData = async () => {
    setLoading(true);
    setLoadError('');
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
      setLoadError(err.response?.data?.message || 'Could not load workspace data. Check the backend connection and retry.');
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
        setFormError('');
        setMsg('Company added successfully!');
        setCompName('');
        setCompCode('');
        setCompPhone('');
        setCompAddress('');
        fetchDashboardData();
      }
    } catch (err) {
      setFormError(err.response?.data?.message || 'Could not save the company. Please try again.');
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
        setFormError('');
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
      setFormError(err.response?.data?.message || 'Could not save the medical store. Please try again.');
    }
  };

  const handleCreateMedicine = async (e) => {
    e.preventDefault();
    if (!medCompanyId) {
      setFormError('Select a pharma company before saving the medicine.');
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
        setFormError('');
        setMsg(`Medicine "${medBrand}" added successfully!`);
        setMedBrand('');
        setMedGeneric('');
        setMedCostBox('');
        setMedTpBox('');
        setMedMrpBox('');
        fetchDashboardData();
      }
    } catch (err) {
      setFormError(err.response?.data?.message || 'Failed to add medicine.');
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
        setFormError('');
        setMsg('Expense recorded successfully!');
        setExpTitle('');
        setExpAmount('');
        setExpPaidTo('');
        fetchDashboardData();
      }
    } catch (err) {
      setFormError(err.response?.data?.message || 'Could not record the expense.');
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

      setFormError('');
      setMsg('Payment transaction posted to ledger successfully!');
      setShowPaymentModal(false);
      setPayAmount('');
      setPayNotes('');
      fetchDashboardData();
    } catch (err) {
      setFormError(err.response?.data?.message || 'Failed to record payment.');
    }
  };

  const handleNavSelect = (key) => {
    setInitialStoreId('');
    if (key === 'payments') {
      setSelectedPartyId((prev) => prev || customers[0]?._id || '');
      setShowPaymentModal(true);
      return;
    }
    setActiveTab(key);
  };

  return (
    <WorkspaceLayout
      navGroups={navGroups}
      homeItem={homeNav}
      active={activeTab}
      onSelect={handleNavSelect}
      action={activeTab !== 'billing' ? { key: 'billing', label: 'New Invoice' } : null}
    >

      {['inventory', 'purchases', 'sales', 'statements'].includes(activeTab) && <Operations key={activeTab} mode={activeTab} initialStoreId={activeTab === 'sales' ? initialStoreId : ''} companies={companies} customers={customers} medicines={medicines} onSaved={fetchDashboardData} canCancel={activeTab === 'sales'} />}
      {activeTab === 'billing' && <FastBillingTerminal onBack={() => setActiveTab('overview')} onSaved={fetchDashboardData} />}
      {activeTab === 'warehouse' && <WarehouseDashboard />}
      {activeTab === 'expiry' && <ExpiryAlerts />}
      {activeTab === 'delivery' && <DeliveryDashboard />}
      {activeTab === 'returns' && <Returns customers={customers} companies={companies} onSaved={fetchDashboardData} />}
      {activeTab === 'profit' && <ProfitReport />}

      {activeTab === 'backups' && <Backups />}
      {activeTab === 'audit' && <AuditLog />}
      {activeTab === 'users' && <StaffAccounts />}
      {activeTab === 'settings' && <BusinessSettings />}
      {activeTab === 'import' && <DataImport onSaved={fetchDashboardData} />}

      {loadError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] p-3.5 text-sm text-[var(--danger-text)]">
          <span>{loadError}</span>
          <button type="button" onClick={fetchDashboardData} className="font-semibold underline cursor-pointer" disabled={loading}>Retry</button>
        </div>
      )}
      {msg && (
        <div role="status" className="p-3.5 bg-[var(--success-soft)] border border-[var(--success)]/30 rounded-xl text-sm text-[var(--success-text)] font-medium flex items-center justify-between">
          <span className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4" /> {msg}</span>
          <button type="button" onClick={() => setMsg('')} className="opacity-70 hover:opacity-100 cursor-pointer" aria-label="Dismiss">✕</button>
        </div>
      )}
      {formError && (
        <div role="alert" className="p-3.5 bg-[var(--danger-soft)] border border-[var(--danger)]/30 rounded-xl text-sm text-[var(--danger-text)] font-medium flex items-center justify-between gap-3">
          <span className="flex items-center gap-2"><AlertTriangle className="w-4 h-4 shrink-0" /> {formError}</span>
          <button type="button" onClick={() => setFormError('')} className="opacity-70 hover:opacity-100 cursor-pointer" aria-label="Dismiss">✕</button>
        </div>
      )}

      {activeTab === 'overview' && (
        <HomeView
          summary={summary}
          dailySales={dailySales}
          medicines={medicines}
          loading={loading}
          onNavigate={handleNavSelect}
          onOpenPayment={() => {
            setSelectedPartyId((prev) => prev || customers[0]?._id || '');
            setShowPaymentModal(true);
          }}
        />
      )}

      {/* TAB 2: MEDICINES MASTER */}
      {activeTab === 'master_medicine' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-2xl p-5 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--primary)] flex items-center gap-1.5">
              <Plus className="w-4 h-4" /> Add New Medicine / Product
            </h3>
            <form onSubmit={handleCreateMedicine} className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase mb-1">Brand Name</label>
                <input
                  type="text"
                  required
                  value={medBrand}
                  onChange={(e) => setMedBrand(e.target.value)}
                  placeholder="e.g. Panadol 500mg, Augmentin 625mg"
                  className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-lg p-2 text-sm text-[var(--text-primary)]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase mb-1">Generic Formula</label>
                <input
                  type="text"
                  required
                  value={medGeneric}
                  onChange={(e) => setMedGeneric(e.target.value)}
                  placeholder="e.g. Paracetamol 500mg"
                  className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-lg p-2 text-sm text-[var(--text-primary)]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase mb-1">Category</label>
                  <select
                    value={medCategory}
                    onChange={(e) => setMedCategory(e.target.value)}
                    className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-lg p-2 text-sm text-[var(--text-primary)]"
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
                  <label className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase mb-1">Manufacturer</label>
                  <select
                    required
                    value={medCompanyId}
                    onChange={(e) => setMedCompanyId(e.target.value)}
                    className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-lg p-2 text-sm text-[var(--text-primary)]"
                  >
                    <option value="">-- Choose Company --</option>
                    {companies.map(c => <option key={c._id} value={c._id}>{c.name}</option>)}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase mb-1">Cost / Box (Rs)</label>
                  <input
                    type="number"
                    required
                    value={medCostBox}
                    onChange={(e) => setMedCostBox(e.target.value)}
                    placeholder="88"
                    className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-lg p-2 text-sm font-mono text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[var(--success-text)] uppercase mb-1">TP / Box (Rs)</label>
                  <input
                    type="number"
                    required
                    value={medTpBox}
                    onChange={(e) => setMedTpBox(e.target.value)}
                    placeholder="110"
                    className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-lg p-2 text-xs font-mono text-[var(--success-text)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase mb-1">MRP / Box (Rs)</label>
                  <input
                    type="number"
                    value={medMrpBox}
                    onChange={(e) => setMedMrpBox(e.target.value)}
                    placeholder="150"
                    className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-lg p-2 text-sm font-mono text-[var(--text-primary)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase mb-1">Boxes/Carton</label>
                  <input
                    type="number"
                    value={medBoxesPerCarton}
                    onChange={(e) => setMedBoxesPerCarton(e.target.value)}
                    className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-lg p-2 text-sm font-mono text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase mb-1">Trade Disc %</label>
                  <input
                    type="number"
                    value={medDiscount}
                    onChange={(e) => setMedDiscount(e.target.value)}
                    className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-lg p-2 text-sm font-mono text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase mb-1">Reorder Box</label>
                  <input
                    type="number"
                    value={medReorder}
                    onChange={(e) => setMedReorder(e.target.value)}
                    className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-lg p-2 text-sm font-mono text-[var(--text-primary)]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase mb-1">Warehouse Rack / Shelf</label>
                <input
                  type="text"
                  value={medRack}
                  onChange={(e) => setMedRack(e.target.value)}
                  placeholder="e.g. Rack A-1"
                  className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-lg p-2 text-sm text-[var(--text-primary)]"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 bg-[var(--btn-primary)] hover:bg-[var(--btn-primary-hover)] text-white font-bold rounded-xl text-xs shadow-lg shadow-[var(--shadow-md)]"
              >
                Register Medicine Master
              </button>
            </form>
          </div>

          <div className="lg:col-span-2 bg-[var(--bg-surface)] border border-[var(--border)] rounded-2xl p-5 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              Registered Products / Medicines ({medicines.length})
            </h3>
            {medicines.length === 0 ? (
              <div className="text-center py-10 text-[var(--text-muted)] text-xs">
                No medicines registered yet. Use the form on the left to add your first medicine.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="text-[var(--text-secondary)] border-b border-[var(--border)] font-semibold">
                      <th className="py-2.5 px-3">Brand Name</th>
                      <th className="py-2.5 px-3">Generic Formula</th>
                      <th className="py-2.5 px-3">Company</th>
                      <th className="py-2.5 px-3 text-right">Cost / Box</th>
                      <th className="py-2.5 px-3 text-right">TP / Box</th>
                      <th className="py-2.5 px-3 text-right">MRP</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)] font-mono">
                    {medicines.map((m) => (
                      <tr key={m._id} className="hover:bg-[var(--bg-hover)] font-sans">
                        <td className="py-3 px-3 font-semibold text-[var(--text-primary)]">
                          {m.brandName}
                          <span className="block text-[11px] text-[var(--text-muted)] font-mono">{m.category} • 1 Ctn = {m.packaging?.boxesPerCarton || 20} Boxes</span>
                        </td>
                        <td className="py-3 px-3 text-[var(--text-secondary)] text-xs">{m.genericFormula}</td>
                        <td className="py-3 px-3 text-[var(--primary)] text-xs">{m.company?.name || '-'}</td>
                        <td className="py-3 px-3 text-right font-mono text-[var(--text-secondary)]">Rs. {m.pricing?.costPerBox}</td>
                        <td className="py-3 px-3 text-right font-mono font-bold text-[var(--success-text)]">Rs. {m.pricing?.tpPerBox}</td>
                        <td className="py-3 px-3 text-right font-mono text-[var(--text-primary)]">Rs. {m.pricing?.mrpPerBox}</td>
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
          <div className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-2xl p-5 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">Add Pharma Manufacturer</h3>
            <form onSubmit={handleCreateCompany} className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase mb-1">Company Name</label>
                <input
                  type="text"
                  required
                  value={compName}
                  onChange={(e) => setCompName(e.target.value)}
                  placeholder="e.g. GlaxoSmithKline (GSK), Getz Pharma"
                  className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-lg p-2 text-sm text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase mb-1">Code</label>
                <input
                  type="text"
                  value={compCode}
                  onChange={(e) => setCompCode(e.target.value)}
                  placeholder="GSK"
                  className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-lg p-2 text-sm text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase mb-1">Phone</label>
                <input
                  type="text"
                  value={compPhone}
                  onChange={(e) => setCompPhone(e.target.value)}
                  placeholder="021-35060000"
                  className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-lg p-2 text-sm text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase mb-1">Payment Terms (Days)</label>
                <input
                  type="number"
                  value={compDays}
                  onChange={(e) => setCompDays(e.target.value)}
                  className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-lg p-2 text-sm font-mono text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase mb-1">Address</label>
                <input
                  type="text"
                  value={compAddress}
                  onChange={(e) => setCompAddress(e.target.value)}
                  placeholder="e.g. S.I.T.E Area, Karachi"
                  className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-lg p-2 text-sm text-[var(--text-primary)]"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 bg-[var(--btn-warning)] hover:bg-[var(--btn-warning-hover)] text-white font-bold rounded-xl text-xs shadow-lg shadow-[var(--shadow-md)]"
              >
                Add Pharma Company
              </button>
            </form>
          </div>

          <div className="lg:col-span-2 bg-[var(--bg-surface)] border border-[var(--border)] rounded-2xl p-5 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              Pharma Manufacturers ({companies.length})
            </h3>
            {companies.length === 0 ? (
              <div className="text-center py-10 text-[var(--text-muted)] text-xs">
                No companies registered yet. Add pharma companies (e.g. GSK, Getz, Searle) using the form.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="text-[var(--text-secondary)] border-b border-[var(--border)] font-semibold">
                      <th className="py-2.5 px-3">Company Name</th>
                      <th className="py-2.5 px-3">Code</th>
                      <th className="py-2.5 px-3">Contact</th>
                      <th className="py-2.5 px-3 text-right">Payable Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)] font-mono">
                    {companies.map((c) => (
                      <tr key={c._id} className="hover:bg-[var(--bg-hover)] font-sans">
                        <td className="py-3 px-3 font-semibold text-[var(--text-primary)]">{c.name}</td>
                        <td className="py-3 px-3 font-mono text-[var(--primary)]">{c.code}</td>
                        <td className="py-3 px-3 text-[var(--text-secondary)] text-xs">{c.phone || '-'}</td>
                        <td className="py-3 px-3 text-right font-mono font-bold text-[var(--danger-text)]">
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
          <div className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-2xl p-5 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">Add New Medical Store</h3>
            <form onSubmit={handleCreateCustomer} className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase mb-1">Store Name</label>
                <input
                  type="text"
                  required
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  placeholder="e.g. Al-Shifa Pharmacy"
                  className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-lg p-2 text-sm text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase mb-1">Owner Name</label>
                <input
                  type="text"
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  placeholder="e.g. Asif Farooqi"
                  className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-lg p-2 text-sm text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase mb-1">Phone Number</label>
                <input
                  type="text"
                  required
                  value={storePhone}
                  onChange={(e) => setStorePhone(e.target.value)}
                  placeholder="0300-1234567"
                  className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-lg p-2 text-sm text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase mb-1">Route / Area Tagging</label>
                <input
                  type="text"
                  required
                  value={storeRoute}
                  onChange={(e) => setStoreRoute(e.target.value)}
                  placeholder="e.g. Saddar Route, Gulshan Route"
                  className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-lg p-2 text-sm text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase mb-1">Drug License #</label>
                <input
                  type="text"
                  value={storeLicense}
                  onChange={(e) => setStoreLicense(e.target.value)}
                  placeholder="DL-KHI-2024"
                  className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-lg p-2 text-sm text-[var(--text-primary)]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase mb-1">Credit Limit</label>
                  <input
                    type="number"
                    value={storeCreditLimit}
                    onChange={(e) => setStoreCreditLimit(e.target.value)}
                    className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-lg p-2 text-sm font-mono text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase mb-1">Credit Days</label>
                  <input
                    type="number"
                    value={storeCreditDays}
                    onChange={(e) => setStoreCreditDays(e.target.value)}
                    className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-lg p-2 text-sm font-mono text-[var(--text-primary)]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase mb-1">Address</label>
                <input
                  type="text"
                  required
                  value={storeAddress}
                  onChange={(e) => setStoreAddress(e.target.value)}
                  placeholder="Shop #, Street, City"
                  className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-lg p-2 text-sm text-[var(--text-primary)]"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 bg-[var(--btn-primary)] hover:bg-[var(--btn-primary-hover)] text-white font-bold rounded-xl text-xs shadow-lg shadow-[var(--shadow-md)]"
              >
                Register Medical Store
              </button>
            </form>
          </div>

          <div className="lg:col-span-2 bg-[var(--bg-surface)] border border-[var(--border)] rounded-2xl p-5 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              Registered Medical Stores ({customers.length})
            </h3>
            {customers.length === 0 ? (
              <div className="text-center py-10 text-[var(--text-muted)] text-xs">
                No medical stores registered yet. Register medical stores to start billing.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="text-[var(--text-secondary)] border-b border-[var(--border)] font-semibold">
                      <th className="py-2.5 px-3">Store Name</th>
                      <th className="py-2.5 px-3">Route</th>
                      <th className="py-2.5 px-3 text-right">Current Udhaar</th>
                      <th className="py-2.5 px-3 text-right">Credit Limit</th>
                      <th className="py-2.5 px-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)] font-mono">
                    {customers.map((c) => (
                      <tr key={c._id} className="hover:bg-[var(--bg-hover)] font-sans">
                        <td className="py-3 px-3 font-semibold text-[var(--text-primary)]">
                          {c.storeName}
                          <span className="block text-[11px] text-[var(--text-muted)]">{c.phone}</span>
                        </td>
                        <td className="py-3 px-3 text-[var(--text-primary)]">{c.routeArea}</td>
                        <td className="py-3 px-3 text-right font-mono font-bold text-[var(--warning-text)]">
                          Rs. {c.currentBalance?.toLocaleString()}
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-[var(--success-text)]">
                          Rs. {c.creditLimit?.toLocaleString()} ({c.creditDays}d)
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex flex-wrap gap-3">
                            <button type="button" className="text-[var(--primary)] hover:underline"
                              onClick={() => { setInitialStoreId(c._id); setActiveTab('sales'); }}>
                              New invoice
                            </button>
                            <button type="button" className="text-[var(--primary)] hover:underline"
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
            <div className="bg-[var(--bg-surface)] border border-[var(--border)] p-4 rounded-2xl">
              <span className="text-xs font-bold text-[var(--text-secondary)] uppercase">Total Receivables</span>
              <p className="text-xl font-bold text-[var(--text-primary)] font-mono mt-1">
                Rs. {agingData.totals?.totalReceivable?.toLocaleString()}
              </p>
            </div>
            <div className="bg-[var(--success-soft)] border border-[var(--success)]/40 p-4 rounded-2xl">
              <span className="text-xs font-bold text-[var(--success-text)] uppercase">1–15 Days</span>
              <p className="text-xl font-bold text-[var(--success-text)] font-mono mt-1">
                Rs. {agingData.totals?.days0to15?.toLocaleString()}
              </p>
            </div>
            <div className="bg-[var(--warning-soft)] border border-[var(--warning)]/40 p-4 rounded-2xl">
              <span className="text-xs font-bold text-[var(--warning-text)] uppercase">16–30 Days</span>
              <p className="text-xl font-bold text-[var(--warning-text)] font-mono mt-1">
                Rs. {agingData.totals?.days16to30?.toLocaleString()}
              </p>
            </div>
            <div className="bg-[var(--danger-soft)] border border-[var(--danger)]/40 p-4 rounded-2xl">
              <span className="text-xs font-bold text-[var(--danger-text)] uppercase">30+ Days (Overdue)</span>
              <p className="text-xl font-bold text-[var(--danger-text)] font-mono mt-1">
                Rs. {agingData.totals?.days30Plus?.toLocaleString()}
              </p>
            </div>
          </div>

          <div className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Customer Recovery Aging List
              </h3>
              <button
                onClick={() => {
                  setSelectedPartyId('');
                  setShowPaymentModal(true);
                }}
                className="px-3 py-1.5 bg-[var(--btn-primary)] hover:bg-[var(--btn-primary-hover)] text-white text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-md"
              >
                <Plus className="w-3.5 h-3.5" /> Record Payment Receipt
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="text-[var(--text-secondary)] border-b border-[var(--border)]">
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
                <tbody className="divide-y divide-[var(--border)] font-mono">
                  {agingData.customers?.map((c) => (
                    <tr key={c.customerId} className="hover:bg-[var(--bg-hover)] font-sans">
                      <td className="py-3 px-3 font-semibold text-[var(--text-primary)]">
                        {c.storeName}
                        <span className="block text-[11px] text-[var(--text-muted)] font-normal">Prop: {c.ownerName}</span>
                      </td>
                      <td className="py-3 px-3 text-[var(--text-primary)] text-xs">{c.routeArea}</td>
                      <td className="py-3 px-3 text-[var(--text-secondary)] font-mono text-xs">{c.phone}</td>
                      <td className="py-3 px-3 text-right font-mono font-bold text-[var(--text-primary)] text-sm">
                        Rs. {c.totalBalance?.toLocaleString()}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-[var(--success-text)]">Rs. {c.days0to15?.toLocaleString()}</td>
                      <td className="py-3 px-3 text-right font-mono text-[var(--warning-text)]">Rs. {c.days16to30?.toLocaleString()}</td>
                      <td className="py-3 px-3 text-right font-mono font-bold text-[var(--danger-text)]">
                        Rs. {c.days30Plus?.toLocaleString()}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                          c.riskLevel === 'HIGH'
                            ? 'bg-[var(--btn-danger)] text-white'
                            : c.riskLevel === 'MEDIUM'
                            ? 'bg-[var(--warning-soft)] text-[var(--warning-text)] border border-[var(--warning)]/40'
                            : 'bg-[var(--success-soft)] text-[var(--success-text)]'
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
          <div className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-2xl p-5 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--primary)] flex items-center gap-2">
              <TrendingUp className="w-4 h-4" /> Top Fast Moving Medicines
            </h3>
            {fastSlow.fastMoving?.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-6 text-center">No sales history yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left font-mono">
                  <thead>
                    <tr className="text-[var(--text-secondary)] border-b border-[var(--border)]">
                      <th className="py-2">Medicine</th>
                      <th className="py-2 text-right">Sold Boxes</th>
                      <th className="py-2 text-right">Revenue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {fastSlow.fastMoving?.map((item, idx) => (
                      <tr key={idx}>
                        <td className="py-2.5 font-sans font-medium text-[var(--text-primary)]">{item.medicine?.brandName || 'Medicine'}</td>
                        <td className="py-2.5 text-right text-[var(--success-text)] font-bold">{item.totalBoxesSold} boxes</td>
                        <td className="py-2.5 text-right text-[var(--text-primary)]">Rs. {item.totalRevenue?.toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-2xl p-5 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--warning-text)] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4" /> Slow Moving Stock Radar
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left font-mono">
                <thead>
                  <tr className="text-[var(--text-secondary)] border-b border-[var(--border)]">
                    <th className="py-2">Medicine</th>
                    <th className="py-2">Company</th>
                    <th className="py-2 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {fastSlow.slowMoving?.map((med) => (
                    <tr key={med._id}>
                      <td className="py-2.5 font-sans font-medium text-[var(--text-primary)]">{med.brandName}</td>
                      <td className="py-2.5 text-[var(--text-secondary)]">{med.company?.name || '-'}</td>
                      <td className="py-2.5 text-center font-sans">
                        <span className="px-2 py-0.5 rounded bg-[var(--warning-soft)] text-[var(--warning-text)] text-[11px] border border-[var(--warning)]/30">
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
          <div className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-2xl p-5 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">Record Daily Office Expense</h3>
            <form onSubmit={handleCreateExpense} className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase mb-1">Expense Title</label>
                <input
                  type="text"
                  required
                  value={expTitle}
                  onChange={(e) => setExpTitle(e.target.value)}
                  placeholder="e.g. Delivery Bike Petrol"
                  className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-lg p-2 text-sm text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase mb-1">Category</label>
                <select
                  value={expCategory}
                  onChange={(e) => setExpCategory(e.target.value)}
                  className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-lg p-2 text-sm text-[var(--text-primary)]"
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
                <label className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase mb-1">Amount (Rs.)</label>
                <input
                  type="number"
                  required
                  value={expAmount}
                  onChange={(e) => setExpAmount(e.target.value)}
                  placeholder="Rs. 500"
                  className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-lg p-2 text-sm font-mono text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase mb-1">Paid To</label>
                <input
                  type="text"
                  value={expPaidTo}
                  onChange={(e) => setExpPaidTo(e.target.value)}
                  placeholder="e.g. PSO Pump"
                  className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-lg p-2 text-sm text-[var(--text-primary)]"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 bg-[var(--btn-primary)] hover:bg-[var(--btn-primary-hover)] text-white font-bold rounded-xl text-xs shadow-lg shadow-[var(--shadow-md)]"
              >
                Save Expense
              </button>
            </form>
          </div>

          <div className="lg:col-span-2 bg-[var(--bg-surface)] border border-[var(--border)] rounded-2xl p-5 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              Daily Expense Book & Cash Outflow
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left font-mono">
                <thead>
                  <tr className="text-[var(--text-secondary)] border-b border-[var(--border)]">
                    <th className="py-2.5 px-3">Title</th>
                    <th className="py-2.5 px-3">Category</th>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {expenses.map((e) => (
                    <tr key={e._id} className="hover:bg-[var(--bg-hover)]">
                      <td className="py-3 px-3 font-sans font-medium text-[var(--text-primary)]">{e.title}</td>
                      <td className="py-3 px-3 text-[var(--text-secondary)] text-xs font-sans capitalize">{e.category?.replace('_', ' ')}</td>
                      <td className="py-3 px-3 text-[var(--text-secondary)]">{new Date(e.date).toLocaleDateString()}</td>
                      <td className="py-3 px-3 text-right font-bold text-[var(--danger-text)]">Rs. {e.amount?.toLocaleString()}</td>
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-[var(--bg-surface)] border border-[var(--border-strong)] rounded-2xl w-full max-w-md p-6 space-y-4 shadow-[var(--shadow-lg)]">
            <h3 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-[var(--success-text)]" /> Receive Customer Payment (Khata)
            </h3>

            <form onSubmit={handleRecordPayment} className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase mb-1">Select Medical Store</label>
                <select
                  required
                  value={selectedPartyId}
                  onChange={(e) => setSelectedPartyId(e.target.value)}
                  className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-xl px-3 py-2 text-sm text-[var(--text-primary)]"
                >
                  <option value="">-- Choose Store --</option>
                  {customers.map(c => <option key={c._id} value={c._id}>{c.storeName} (Bal: Rs. {c.currentBalance?.toLocaleString()})</option>)}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase mb-1">Payment Amount (Rs.)</label>
                <input
                  type="number"
                  required
                  min="0.01"
                  step="0.01"
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  placeholder="Rs. 10,000"
                  className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-xl px-3 py-2 text-sm font-mono text-[var(--text-primary)]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase mb-1">Payment Mode</label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value)}
                  className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-xl px-3 py-2 text-sm text-[var(--text-primary)]"
                >
                  <option value="cash">Cash Collection</option>
                  <option value="cheque">Cheque</option>
                  <option value="bank_transfer">Online Bank Transfer</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase mb-1">Notes / Voucher Reference</label>
                <input
                  type="text"
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  placeholder="e.g. Bank Al-Habib Cheque #88192"
                  className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-xl px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowPaymentModal(false)}
                  disabled={paymentPending}
                  className="px-4 py-2 bg-[var(--bg-subtle)] text-[var(--text-primary)] rounded-xl text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={paymentPending}
                  className="px-4 py-2 bg-[var(--btn-primary)] hover:bg-[var(--btn-primary-hover)] text-white font-bold rounded-xl text-xs shadow-lg shadow-[var(--shadow-md)]"
                >
                  {paymentPending ? 'Posting payment…' : 'Post Payment to Ledger'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </WorkspaceLayout>
  );
}
