import React, { lazy, Suspense, useState, useEffect, useRef } from 'react';
import ExportCsv from '../components/ExportCsv';
import Period, { pakistanDate } from '../components/Period';
import HomeView from './HomeView';
import WorkspaceLayout from '../components/WorkspaceLayout';
import {
  LayoutDashboard, RotateCcw, Store, BookOpen,
  Wallet, Search, PencilLine, UserPlus
} from 'lucide-react';
const AuditLog = lazy(()=>import('../components/AuditLog'));
const StaffAccounts = lazy(()=>import('../components/StaffAccounts'));
const BusinessSettings = lazy(()=>import('../components/BusinessSettings'));
const Backups = lazy(()=>import('../components/Backups'));
const ExpiryAlerts = lazy(()=>import('../components/ExpiryAlerts'));
const MonthlyActivity = lazy(()=>import('../components/MonthlyActivity'));
import api from '../api/client';
import { navigateWorkspace } from '../useWorkspaceLocation.js';
import { workspacePaths } from '../workspaceRoutes.js';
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
  CheckCircle2,
  Phone,
  BarChart3,
  Pill,
  Warehouse,
  Truck
} from 'lucide-react';

const MedicinesWorkspace = lazy(() => import('./MedicinesWorkspace'));
const FastBillingTerminal = lazy(() => import('./FastBillingTerminal'));
const WarehouseDashboard = lazy(() => import('./WarehouseDashboard'));
const DeliveryDashboard = lazy(() => import('./DeliveryDashboard'));
const DataImport = lazy(() => import('../components/DataImport'));
const ProfitReport = lazy(() => import('../components/ProfitReport'));
const Returns = lazy(() => import('../components/Returns'));
const Operations = lazy(() => import('../components/Operations'));
const StockOverview = lazy(() => import('../components/StockOverview'));

const homeNav = { key: 'overview', label: 'Home', icon: LayoutDashboard };
const screenData = {
  overview: ['summary'], purchases: ['companies', 'medicines'], sales: ['customers'],
  sales_report: ['customers'], purchase_report: ['companies'], customer_report: ['customers'],
  batchInventory: ['medicines'], statements: ['companies', 'customers'], returns: ['companies', 'customers'],
  master_medicine: ['companies'], master_company: ['companies'], master_store: ['customers'],
  aging: ['aging'], fast_slow: ['movement'], expenses: ['expenses'], payments: ['customers'], supplier_payment: ['companies']
};

const navGroups = [
  {
    key: 'registration',
    label: 'Registration',
    icon: UserPlus,
    items: [
      { key: 'master_store', label: 'Medical Stores', icon: Store },
      { key: 'master_company', label: 'Companies', icon: Building2 },
      { key: 'master_medicine', label: 'Medicines', icon: Pill },
    ],
  },
  {
    key: 'transaction',
    label: 'Transaction',
    icon: Receipt,
    items: [
      { key: 'billing', label: 'New Sale Invoice', shortcut: 'F2', icon: Receipt },
      { key: 'purchases', label: 'Purchase / Receive Stock', shortcut: 'F3', icon: ShoppingBag },
      { key: 'payments', label: 'Receipt Voucher', shortcut: 'F4', icon: Wallet },
      { key: 'supplier_payment', label: 'Payment Voucher', icon: CreditCard },
      { key: 'expenses', label: 'Expense Voucher', icon: DollarSign },
      { key: 'warehouse', label: 'Warehouse', icon: Warehouse },
      { key: 'delivery', label: 'Delivery Sheets', icon: Truck },
    ],
  },
  {
    key: 'correction',
    label: 'Correction',
    icon: PencilLine,
    items: [
      { key: 'sales', label: 'Correct / Cancel Invoice', icon: FileText },
      { key: 'returns', label: 'Returns & Claims', icon: RotateCcw },
    ],
  },
  {
    key: 'reports',
    label: 'Reports',
    icon: BarChart3,
    items: [
      { key: 'sales_report', label: 'Sales Report', icon: FileText },
      { key: 'purchase_report', label: 'Purchase Report', icon: ShoppingBag },
      { key: 'customer_report', label: 'Customer Report', icon: Store },
      { key: 'statements', label: 'Party System', icon: BookOpen },
      { key: 'aging', label: 'Credit Aging', icon: CreditCard },
      { key: 'profit', label: 'Profit Reports', icon: TrendingUp },
      { key: 'monthly_activity', label: 'Monthly Money Report', icon: FileText },
      { key: 'fast_slow', label: 'Stock Movement', icon: BarChart3 },
      { key: 'inventory', label: 'Company Stock', shortcut: 'F5', icon: Search },
      { key: 'expiry', label: 'Expiry & Alerts', icon: Clock },
    ],
  },
];

export default function AdminDashboard({ headerNavigation, onShowTour, activeTab, query }) {
  const storeId = query.get('store') || '';
  const reportMode = { sales_report: 'sales', purchase_report: 'purchases' }[activeTab];
  const paymentOpen = activeTab === 'payments' || activeTab === 'supplier_payment';
  const paymentParty = activeTab === 'supplier_payment' ? 'company' : 'customer';
  const [summary, setSummary] = useState(null);
  const [fastSlow, setFastSlow] = useState(null);
  const [agingData, setAgingData] = useState(null);
  const [companies, setCompanies] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [medicines, setMedicines] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');
  const [formError, setFormError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [expenseInfo,setExpenseInfo]=useState({});
  const [dates,setDates]=useState({});
  const reportDates = dates[activeTab];
  const dateBar = <Period key={activeTab} value={reportDates||{}} onApply={range=>setDates(prev=>({...prev,[activeTab]:{...range,medicine:reportDates?.medicine}}))}/>;
  const dataRequest = useRef(null);
  const dataScreen = activeTab === 'inventory' && query.get('view') === 'batches' ? 'batchInventory' : activeTab;

  // Payment Form modal
  const [paymentPending, setPaymentPending] = useState(false);
  const [paymentError, setPaymentError] = useState('');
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

  // New Expense form
  const [expTitle, setExpTitle] = useState('');
  const [expCategory, setExpCategory] = useState('petrol_fuel');
  const [expAmount, setExpAmount] = useState('');
  const [expPaidTo, setExpPaidTo] = useState('');

  useEffect(() => {
    fetchDashboardData();
    return () => dataRequest.current?.abort();
  }, [dataScreen,reportDates]);

  useEffect(() => {
    if (!paymentOpen) return;
    setSelectedPartyId(paymentParty === 'customer' ? storeId : '');
    setPayAmount('');
    setPayMethod('cash');
    setPayNotes('');
    setPaymentError('');
  }, [paymentOpen, paymentParty, storeId]);

  useEffect(() => {
    const isTypingTarget = (target) => target instanceof HTMLElement &&
      (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable);
    const onKeyDown = (e) => {
      if (e.defaultPrevented || document.querySelector('dialog[open], [aria-modal="true"]')) return;
      if(e.key==='F6'){ e.preventDefault(); setActiveTab('sales'); return; }
      if (isTypingTarget(e.target) || isTypingTarget(document.activeElement)) return;
      if (e.key === 'F2') {
        e.preventDefault();
        setActiveTab('billing');
      } else if (e.key === 'F3') {
        e.preventDefault();
        setActiveTab('purchases');
      } else if (e.key === 'F4') {
        e.preventDefault();
        setActiveTab('payments');
      } else if (e.key === 'F5') {
        e.preventDefault();
        setActiveTab('inventory');
      } else if (e.key === 'Escape' && activeTab !== 'overview') {
        setActiveTab('overview');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab]);

  const fetchDashboardData = async () => {
    dataRequest.current?.abort();
    const controller = new AbortController();
    dataRequest.current = controller;
    const resources = screenData[dataScreen] || [];
    setLoading(resources.length > 0);
    setLoadError('');
    const endpoints = {
      summary: ['/reports/dashboard-summary', setSummary], movement: ['/reports/fast-slow-moving', setFastSlow],
      aging: ['/ledgers/aging', setAgingData], companies: ['/companies', setCompanies],
      customers: ['/customers', setCustomers], medicines: ['/medicines', setMedicines],
      expenses: ['/expenses', data => {setExpenses(data.expenses || []);setExpenseInfo({total:data.totalExpense,more:data.hasMore})}]
    };
    await Promise.all(resources.map(async name => {
      const [path, update] = endpoints[name];
      try {
        const { data } = await api.get(path, { signal: controller.signal, params: name==='expenses'?{page:1,...reportDates}:reportDates });
        if (!controller.signal.aborted && data.success) update(data.data);
      } catch (err) {
        if (!controller.signal.aborted) setLoadError(err.response?.data?.message || 'Could not load this screen. Please try again.');
      }
    }));
    if (!controller.signal.aborted) setLoading(false);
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
    setPaymentError('');
    try {
      await api.post('/ledgers/' + paymentParty + '-payment', {
        [paymentParty + 'Id']: selectedPartyId,
        amount: Number(payAmount),
        paymentMethod: payMethod,
        description: payNotes
      });

      setFormError('');
      setMsg('Payment transaction posted to ledger successfully!');
      setPayAmount('');
      setPayNotes('');
      fetchDashboardData();
    } catch (err) {
      setPaymentError(err.response?.data?.message || 'Failed to record payment.');
    } finally {
      setPaymentPending(false);
    }
  };

  function openPayment(party, partyId = '') {
    const path = workspacePaths[party === 'company' ? 'supplier_payment' : 'payments'];
    navigateWorkspace(path + (partyId ? '?store=' + encodeURIComponent(partyId) : ''));
  }

  function setActiveTab(key) { navigateWorkspace(workspacePaths[key]); }

  return (
    <WorkspaceLayout
      headerNavigation={headerNavigation}
      navGroups={navGroups}
      homeItem={homeNav}
      active={activeTab}
      onSelect={setActiveTab}
      action={activeTab !== 'billing' ? { key: 'billing', label: 'New Invoice' } : null}
    >
      <Suspense fallback={<p role="status" className="p-4 text-[var(--text-secondary)]">Loading screen…</p>}>
      {activeTab === 'inventory' && query.get('view') !== 'batches' && <StockOverview />}
      {(reportMode || ['purchases', 'sales', 'statements', 'customer_report'].includes(activeTab) || (activeTab === 'inventory' && query.get('view') === 'batches')) &&
        <Operations key={`${activeTab}:${storeId}`} mode={reportMode || (activeTab === 'customer_report' ? 'statements' : activeTab)}
          customerReport={activeTab === 'customer_report'} reportOnly={Boolean(reportMode)} companies={companies} customers={customers} medicines={medicines}
          initialStore={storeId} initialMedicineId={query.get('medicine') || ''} catalogLoading={loading} onSaved={fetchDashboardData}
          canCancel={activeTab === 'sales'} canManageCatalog />}
      {activeTab === 'billing' && <FastBillingTerminal key={storeId} initialStoreId={storeId} canAddStore onBack={() => setActiveTab('overview')} onSaved={fetchDashboardData} />}
      {activeTab === 'warehouse' && <WarehouseDashboard />}
      {activeTab === 'expiry' && <ExpiryAlerts />}
      {activeTab === 'delivery' && <DeliveryDashboard />}
      {activeTab === 'returns' && <Returns customers={customers} companies={companies} onSaved={fetchDashboardData} />}
      {activeTab === 'profit' && <ProfitReport />}

      {activeTab === 'backups' && <Backups />}
      {activeTab === 'monthly_activity' && <MonthlyActivity />}
      {activeTab === 'audit' && <AuditLog />}
      {activeTab === 'users' && <StaffAccounts />}
      {activeTab === 'settings' && <BusinessSettings />}
      {activeTab === 'import' && <DataImport onSaved={fetchDashboardData} />}

      {loading && !loadError && ['aging', 'fast_slow'].includes(activeTab) && (
        <p role="status" className="rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-4 text-sm text-[var(--text-secondary)]">
          Loading this screen…
        </p>
      )}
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
        <HomeView groups={navGroups} onNavigate={setActiveTab} onShowTour={onShowTour} summary={summary} />
      )}

      {activeTab === 'master_medicine' && (
        <MedicinesWorkspace companies={companies} onChanged={fetchDashboardData} onNavigate={setActiveTab} />
      )}

      {/* TAB 3: COMPANIES MASTER */}
      {activeTab === 'master_company' && (
        <div className="space-y-4 registration">
          <details className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-2xl p-5 space-y-4">
            <summary className="cursor-pointer font-bold">Register supplier <small>· F7</small></summary>
            <form onSubmit={handleCreateCompany} className="registration-grid">
              <div>
                <label htmlFor="reg-compName" className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase mb-1">Company Name</label>
                <input id="reg-compName"
                  type="text"
                  required
                  value={compName}
                  onChange={(e) => setCompName(e.target.value)}
                  placeholder="e.g. GlaxoSmithKline (GSK), Getz Pharma"
                  className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-lg p-2 text-sm text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label htmlFor="reg-compCode" className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase mb-1">Code</label>
                <input id="reg-compCode"
                  type="text"
                  value={compCode}
                  onChange={(e) => setCompCode(e.target.value)}
                  placeholder="GSK"
                  className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-lg p-2 text-sm text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label htmlFor="reg-compPhone" className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase mb-1">Phone</label>
                <input id="reg-compPhone"
                  type="text"
                  value={compPhone}
                  onChange={(e) => setCompPhone(e.target.value)}
                  placeholder="021-35060000"
                  className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-lg p-2 text-sm text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label htmlFor="reg-compDays" className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase mb-1">Payment Terms (Days)</label>
                <input id="reg-compDays"
                  type="number"
                  value={compDays}
                  onChange={(e) => setCompDays(e.target.value)}
                  className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-lg p-2 text-sm font-mono text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label htmlFor="reg-compAddress" className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase mb-1">Address</label>
                <input id="reg-compAddress"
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
          </details>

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
        <div className="space-y-4 registration">
          <details className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-2xl p-5 space-y-4">
            <summary className="cursor-pointer font-bold">Register medical store <small>· F7</small></summary>
            <form onSubmit={handleCreateCustomer} className="registration-grid">
              <div>
                <label htmlFor="reg-storeName" className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase mb-1">Store Name</label>
                <input id="reg-storeName"
                  type="text"
                  required
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  placeholder="e.g. Al-Shifa Pharmacy"
                  className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-lg p-2 text-sm text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label htmlFor="reg-ownerName" className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase mb-1">Owner Name</label>
                <input id="reg-ownerName"
                  type="text"
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  placeholder="e.g. Asif Farooqi"
                  className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-lg p-2 text-sm text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label htmlFor="reg-storePhone" className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase mb-1">Phone Number</label>
                <input id="reg-storePhone"
                  type="text"
                  required
                  value={storePhone}
                  onChange={(e) => setStorePhone(e.target.value)}
                  placeholder="0300-1234567"
                  className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-lg p-2 text-sm text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label htmlFor="reg-storeRoute" className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase mb-1">Route / Area Tagging</label>
                <input id="reg-storeRoute"
                  type="text"
                  required
                  value={storeRoute}
                  onChange={(e) => setStoreRoute(e.target.value)}
                  placeholder="e.g. Saddar Route, Gulshan Route"
                  className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-lg p-2 text-sm text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label htmlFor="reg-storeLicense" className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase mb-1">Drug License #</label>
                <input id="reg-storeLicense"
                  type="text"
                  value={storeLicense}
                  onChange={(e) => setStoreLicense(e.target.value)}
                  placeholder="DL-KHI-2024"
                  className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-lg p-2 text-sm text-[var(--text-primary)]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="reg-storeCreditLimit" className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase mb-1">Credit Limit</label>
                  <input id="reg-storeCreditLimit"
                    type="number"
                    value={storeCreditLimit}
                    onChange={(e) => setStoreCreditLimit(e.target.value)}
                    className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-lg p-2 text-sm font-mono text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label htmlFor="reg-storeCreditDays" className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase mb-1">Credit Days</label>
                  <input id="reg-storeCreditDays"
                    type="number"
                    value={storeCreditDays}
                    onChange={(e) => setStoreCreditDays(e.target.value)}
                    className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-lg p-2 text-sm font-mono text-[var(--text-primary)]"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="reg-storeAddress" className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase mb-1">Address</label>
                <input id="reg-storeAddress"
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
          </details>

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
                              onClick={() => navigateWorkspace(workspacePaths.billing + '?store=' + encodeURIComponent(c._id))}>
                              New invoice
                            </button>
                            <button type="button" className="font-semibold text-[var(--primary)] underline"
                              onClick={() => navigateWorkspace(workspacePaths.customer_report + '?store=' + encodeURIComponent(c._id))}>Customer report</button>
                            <button type="button" className="text-[var(--primary)] hover:underline"
                              onClick={() => navigateWorkspace(workspacePaths.sales + '?store=' + encodeURIComponent(c._id))}>Correct invoices</button>
                            <button type="button" className="text-[var(--primary)] hover:underline"
                              onClick={() => openPayment('customer', c._id)}>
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
                onClick={() => openPayment('customer')}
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
      {activeTab === 'fast_slow' && <>{dateBar}
        <form className="period" onSubmit={e=>{
          e.preventDefault();
          const medicine=e.currentTarget.elements.medicine.value.trim();
          setDates(prev=>({...prev,fast_slow:{...prev.fast_slow,medicine}}));
        }}>
          <label>Brand or formula<input name="medicine" maxLength={120} defaultValue={reportDates?.medicine}/></label>
          <button className="period-run">Filter medicines</button>
        </form></>}
      {activeTab === 'fast_slow' && !loading && !loadError && fastSlow && (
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
            <ExportCsv mode="expenses" path="/expenses" params={reportDates} fields={['date','title','category','paidTo','amount','paymentMode']}/>
            {dateBar}
            {!loading && !loadError && <div className="flex gap-4">
              Total Rs {expenseInfo.total?.toLocaleString()}
              <button disabled={!(reportDates?.page>1)} onClick={()=>setDates(prev=>({...prev,expenses:{...reportDates,page:reportDates.page-1}}))}>Previous</button>
              Page {reportDates?.page||1}
              <button disabled={!expenseInfo.more} onClick={()=>setDates(prev=>({...prev,expenses:{...reportDates,page:(reportDates?.page||1)+1}}))}>Next</button>
            </div>}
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
                  {(!loading && !loadError ? expenses:[]).map((e) => (
                    <tr key={e._id} className="hover:bg-[var(--bg-hover)]">
                      <td className="py-3 px-3 font-sans font-medium text-[var(--text-primary)]">{e.title}</td>
                      <td className="py-3 px-3 text-[var(--text-secondary)] text-xs font-sans capitalize">{e.category?.replace('_', ' ')}</td>
                      <td className="py-3 px-3 text-[var(--text-secondary)]">{pakistanDate(e.date)}</td>
                      <td className="py-3 px-3 text-right font-bold text-[var(--danger-text)]">Rs. {e.amount?.toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {paymentOpen && (
        <section aria-labelledby="payment-title" className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-2xl w-full max-w-lg p-4 sm:p-6 space-y-4 shadow-[var(--shadow-sm)]">
            <h3 id="payment-title" className="text-lg font-bold text-[var(--text-primary)] flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-[var(--success-text)]" /> {paymentParty === 'company' ? 'Pay supplier' : 'Receive store payment'}
            </h3>

            <form onSubmit={handleRecordPayment} className="space-y-3">
              {paymentError && <p role="alert" className="text-sm text-[var(--danger-text)]">{paymentError}</p>}
              <div>
                <label htmlFor="payment-party" className="block text-sm font-bold text-[var(--text-secondary)] mb-1">{paymentParty === 'company' ? 'Company' : 'Medical store'}</label>
                <select
                  id="payment-party"
                  autoFocus
                  required
                  value={selectedPartyId}
                  onChange={(e) => setSelectedPartyId(e.target.value)}
                  className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-xl px-3 py-2 text-sm text-[var(--text-primary)]"
                >
                  <option value="">Select a {paymentParty === 'company' ? 'company' : 'store'}</option>
                  {(paymentParty === 'company' ? companies : customers).map(c => <option key={c._id} value={c._id}>{c.storeName || c.name} (Rs {c.currentBalance?.toLocaleString()})</option>)}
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
                  <option value="cash">Cash</option>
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
                  onClick={() => setActiveTab('overview')}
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
        </section>
      )}

      </Suspense>
    </WorkspaceLayout>
  );
}
