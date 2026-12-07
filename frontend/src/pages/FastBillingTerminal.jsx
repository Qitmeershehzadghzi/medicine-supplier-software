import React, { useState, useEffect, useRef } from 'react';
import api from '../api/client';
import InvoicePrintModal from '../components/InvoicePrintModal';
import { 
  Receipt, 
  Search, 
  Plus, 
  Trash2, 
  Printer, 
  AlertTriangle, 
  CheckCircle2, 
  ShoppingBag, 
  CreditCard, 
  DollarSign, 
  Sparkles,
  Clock,
  Building2,
  Warehouse
} from 'lucide-react';

export default function FastBillingTerminal() {
  const [customers, setCustomers] = useState([]);
  const [medicines, setMedicines] = useState([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMedicine, setSelectedMedicine] = useState(null);
  const [availableBatches, setAvailableBatches] = useState([]);
  const [selectedBatchId, setSelectedBatchId] = useState('');
  const [boxQty, setBoxQty] = useState('');
  const [bonusBoxes, setBonusBoxes] = useState('');
  const [discountPercent, setDiscountPercent] = useState('');
  const [tpPrice, setTpPrice] = useState(0);

  const [cartItems, setCartItems] = useState([]);
  const [paymentMode, setPaymentMode] = useState('credit');
  const [paidAmount, setPaidAmount] = useState('');
  const [notes, setNotes] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [printedInvoice, setPrintedInvoice] = useState(null);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [recentBills, setRecentBills] = useState([]);

  // Quick Customer Registration Modal in POS
  const [showQuickStoreModal, setShowQuickStoreModal] = useState(false);
  const [newStoreName, setNewStoreName] = useState('');
  const [newOwnerName, setNewOwnerName] = useState('');
  const [newStorePhone, setNewStorePhone] = useState('');
  const [newStoreAddress, setNewStoreAddress] = useState('');
  const [newStoreRoute, setNewStoreRoute] = useState('Saddar');
  const [newStoreLimit, setNewStoreLimit] = useState(100000);

  const medSearchInputRef = useRef(null);
  const boxQtyInputRef = useRef(null);

  useEffect(() => {
    fetchInitialData();
    fetchRecentBills();

    const handleKeyDown = (e) => {
      if (e.key === 'F4') {
        e.preventDefault();
        medSearchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const fetchInitialData = async () => {
    try {
      const [cRes, mRes] = await Promise.all([
        api.get('/customers'),
        api.get('/medicines')
      ]);
      if (cRes.data.success) {
        setCustomers(cRes.data.data);
        if (cRes.data.data.length > 0) {
          handleCustomerChange(cRes.data.data[0]._id, cRes.data.data);
        }
      }
      if (mRes.data.success) setMedicines(mRes.data.data);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchRecentBills = async () => {
    try {
      const res = await api.get('/sales');
      if (res.data.success) {
        setRecentBills(res.data.data.slice(0, 5));
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleCustomerChange = async (id, custArray = customers) => {
    setSelectedCustomerId(id);
    const found = custArray.find(c => c._id === id);
    if (found) {
      try {
        const detailRes = await api.get(`/customers/${id}`);
        if (detailRes.data.success) {
          setSelectedCustomer(detailRes.data.data);
        } else {
          setSelectedCustomer(found);
        }
      } catch (err) {
        setSelectedCustomer(found);
      }
    }
  };

  const handleQuickAddCustomer = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/customers', {
        storeName: newStoreName,
        ownerName: newOwnerName,
        phone: newStorePhone,
        address: newStoreAddress,
        routeArea: newStoreRoute,
        creditLimit: Number(newStoreLimit) || 50000,
        creditDays: 15
      });
      if (res.data.success) {
        const createdStore = res.data.data;
        setSuccessMsg(`Medical Store "${newStoreName}" registered successfully!`);
        setShowQuickStoreModal(false);
        setNewStoreName('');
        setNewOwnerName('');
        setNewStorePhone('');
        setNewStoreAddress('');
        
        // Refresh customer list and select the newly created one
        const updatedList = [...customers, createdStore];
        setCustomers(updatedList);
        handleCustomerChange(createdStore._id, updatedList);
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to add store');
    }
  };

  const handleSelectMedicine = async (med) => {
    setSelectedMedicine(med);
    setSearchQuery(med.brandName);
    setTpPrice(med.pricing?.tpPerBox || 0);
    setDiscountPercent(med.pricing?.defaultTradeDiscount || 0);

    try {
      const bRes = await api.get(`/medicines/${med._id}/batches`);
      if (bRes.data.success) {
        setAvailableBatches(bRes.data.data);
        setSelectedBatchId('');
      }
    } catch (err) {
      console.error(err);
    }

    boxQtyInputRef.current?.focus();
  };

  const currentBoxes = Math.floor(Math.max(0, Number(boxQty) || 0));
  const currentGross = currentBoxes * (Number(tpPrice) || 0);
  const currentDiscountAmount = (currentGross * (Number(discountPercent) || 0)) / 100;
  const currentNet = currentGross - currentDiscountAmount;

  const handleAddToCart = () => {
    if (!selectedMedicine) {
      setError('Please select a medicine');
      return;
    }
    if (currentBoxes <= 0 && (!bonusBoxes || Number(bonusBoxes) <= 0)) {
      setError('Please enter at least 1 whole box');
      return;
    }

    const selectedBatch = availableBatches.find(b => b._id === selectedBatchId);

    const newItem = {
      medicineId: selectedMedicine._id,
      brandName: selectedMedicine.brandName,
      genericFormula: selectedMedicine.genericFormula,
      manualBatchId: selectedBatchId || null,
      batchNumber: selectedBatch?.batchNumber || 'FEFO AUTO',
      expiryDate: selectedBatch?.expiryDate || new Date(),
      boxes: currentBoxes,
      bonusBoxes: Math.floor(Number(bonusBoxes) || 0),
      tpPriceBox: Number(tpPrice) || selectedMedicine.pricing.tpPerBox,
      mrpPriceBox: selectedBatch?.mrpPriceBox || selectedMedicine.pricing.mrpPerBox,
      discountPercent: Number(discountPercent) || 0,
      grossAmount: currentGross,
      discountAmount: currentDiscountAmount,
      lineTotal: currentNet
    };

    setCartItems([...cartItems, newItem]);
    
    setSelectedMedicine(null);
    setSearchQuery('');
    setBoxQty('');
    setBonusBoxes('');
    setAvailableBatches([]);
    setSelectedBatchId('');
    setError('');
  };

  const handleRemoveFromCart = (index) => {
    setCartItems(cartItems.filter((_, i) => i !== index));
  };

  const cartGross = cartItems.reduce((sum, item) => sum + item.grossAmount, 0);
  const cartDiscount = cartItems.reduce((sum, item) => sum + item.discountAmount, 0);
  const cartNet = cartGross - cartDiscount;

  const currentBalance = selectedCustomer?.currentBalance || 0;
  const creditLimit = selectedCustomer?.creditLimit || 50000;
  const isCredit = paymentMode === 'credit';
  const effectivePaid = isCredit ? (Number(paidAmount) || 0) : cartNet;
  const creditToAdd = isCredit ? Math.max(0, cartNet - effectivePaid) : 0;
  const projectedBalance = currentBalance + creditToAdd;
  const isCreditExceeded = projectedBalance > creditLimit;

  const handleGenerateInvoice = async () => {
    if (!selectedCustomerId) {
      setError('Please select a Medical Store');
      return;
    }
    if (cartItems.length === 0) {
      setError('Cart is empty. Add at least one medicine');
      return;
    }

    setLoading(true);
    setError('');
    setSuccessMsg('');

    try {
      const payload = {
        customerId: selectedCustomerId,
        items: cartItems,
        paymentMode,
        paidAmount: paymentMode === 'cash' ? 0 : effectivePaid,
        notes
      };

      const res = await api.post('/sales', payload);
      if (res.data.success) {
        setSuccessMsg(`Invoice #${res.data.data.invoiceNumber} created successfully!`);
        setPrintedInvoice({
          ...res.data.data,
          items: res.data.data.items.map(item => ({ ...item,
            medicine: medicines.find(medicine => medicine._id === item.medicine) || item.medicine
          })),
          customer: selectedCustomer
        });
        setIsPrintModalOpen(true);
        setCartItems([]);
        setPaidAmount('');
        setNotes('');
        fetchInitialData();
        fetchRecentBills();
      }
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to create invoice');
    } finally {
      setLoading(false);
    }
  };

  const filteredMedicines = searchQuery.trim() === '' ? [] : medicines.filter(m => 
    m.brandName.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (m.genericFormula || '').toLowerCase().includes(searchQuery.toLowerCase())
  ).slice(0, 6);

  return (
    <div className="space-y-6">
      
      {/* Top Banner & Hotkey Bar */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col lg:flex-row items-center justify-between gap-4 shadow-xl">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center border border-emerald-500/30">
            <Receipt className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-black text-white flex items-center gap-2">
              Wholesale Fast Billing POS
              <span className="text-[10px] uppercase font-bold tracking-widest px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                FEFO Auto Engine Active
              </span>
            </h1>
            <p className="text-xs text-slate-400">High-speed whole-box invoicing for pharmacies & medical stores</p>
          </div>
        </div>

        <div className="flex items-center space-x-2 text-[11px] font-mono text-slate-400 bg-slate-950 px-3 py-1.5 rounded-xl border border-slate-800">
          <span className="flex items-center gap-1"><kbd className="bg-slate-800 text-emerald-300 px-1.5 py-0.5 rounded border border-slate-700">F4</kbd> Search Med</span>
          <span className="text-slate-700">•</span>
          <span className="flex items-center gap-1"><kbd className="bg-slate-800 text-emerald-300 px-1.5 py-0.5 rounded border border-slate-700">Enter</kbd> Add Item</span>
          <span className="text-slate-700">•</span>
          <span className="flex items-center gap-1"><kbd className="bg-slate-800 text-emerald-300 px-1.5 py-0.5 rounded border border-slate-700">Tab</kbd> Next Field</span>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-xs text-red-400 font-medium flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 flex-shrink-0" /> {error}
        </div>
      )}

      {successMsg && (
        <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-xs text-emerald-400 font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 flex-shrink-0" /> {successMsg}
        </div>
      )}

      {/* Helpful First-Time Empty State Banner */}
      {customers.length === 0 && (
        <div className="bg-gradient-to-r from-amber-950/70 to-slate-900 border border-amber-800/40 rounded-2xl p-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <ShoppingBag className="w-6 h-6 text-amber-400 flex-shrink-0" />
            <div>
              <p className="text-xs font-bold text-white">Koi Medical Store registered nahi hai</p>
              <p className="text-[11px] text-slate-400">Invoice banane ke liye pehle Medical Store add karein.</p>
            </div>
          </div>
          <button
            onClick={() => setShowQuickStoreModal(true)}
            className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl text-xs flex items-center gap-1 shadow-md whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" /> + Quick Add Store
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        <div className="lg:col-span-2 space-y-6">
          
          {/* Customer Selection & Khata Status */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <ShoppingBag className="w-4 h-4 text-emerald-400" /> Select Medical Store / Customer
              </label>
              <button
                onClick={() => setShowQuickStoreModal(true)}
                className="text-[11px] font-bold text-emerald-400 hover:text-emerald-300 flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> + Add New Store
              </button>
            </div>

            <select
              value={selectedCustomerId}
              onChange={(e) => handleCustomerChange(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-2.5 text-sm text-white font-medium focus:border-emerald-500 focus:outline-none"
            >
              {customers.length === 0 ? (
                <option value="">-- No Stores Found (Click '+ Add New Store') --</option>
              ) : (
                customers.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.storeName} — ({c.routeArea}) | Bal: Rs. {c.currentBalance?.toLocaleString()}
                  </option>
                ))
              )}
            </select>

            {selectedCustomer && (
              <div className="grid grid-cols-3 gap-3 pt-2 text-xs">
                <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
                  <span className="text-slate-400 block text-[10px] uppercase font-bold">Drug License</span>
                  <span className="text-slate-200 font-mono font-bold">{selectedCustomer.drugLicenseNo || 'DL-PENDING'}</span>
                </div>
                <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
                  <span className="text-slate-400 block text-[10px] uppercase font-bold">Current Balance (Udhaar)</span>
                  <span className={`font-mono font-bold ${selectedCustomer.currentBalance > selectedCustomer.creditLimit ? 'text-red-400' : 'text-amber-300'}`}>
                    Rs. {Number(selectedCustomer.currentBalance || 0).toLocaleString()}
                  </span>
                </div>
                <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
                  <span className="text-slate-400 block text-[10px] uppercase font-bold">Credit Limit</span>
                  <span className="text-emerald-400 font-mono font-bold">
                    Rs. {Number(selectedCustomer.creditLimit || 0).toLocaleString()} ({selectedCustomer.creditDays || 15}d)
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Medicine Search & Wholesale Box Selector */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-emerald-400" /> Fast Product Punching (FEFO Auto-Allocated)
              </h3>
              {medicines.length === 0 && (
                <a
                  href="/"
                  target="_blank"
                  rel="noreferrer"
                  className="text-[11px] font-bold text-cyan-400 hover:text-cyan-300 flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Register Medicine in Admin
                </a>
              )}
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-3.5" />
              <input
                ref={medSearchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (selectedMedicine && e.target.value !== selectedMedicine.brandName) {
                    setSelectedMedicine(null);
                  }
                }}
                placeholder="Search Medicine by Brand Name or Generic Formula (Press F4)..."
                className="w-full bg-slate-950 border border-slate-700 pl-10 pr-4 py-2.5 rounded-xl text-sm text-white focus:border-emerald-500 focus:outline-none"
              />

              {filteredMedicines.length > 0 && !selectedMedicine && (
                <div className="absolute top-12 left-0 right-0 z-20 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl overflow-hidden divide-y divide-slate-800">
                  {filteredMedicines.map((med) => (
                    <button
                      key={med._id}
                      type="button"
                      onClick={() => handleSelectMedicine(med)}
                      className="w-full p-3 text-left hover:bg-slate-800 flex items-center justify-between transition group"
                    >
                      <div>
                        <p className="text-sm font-bold text-white group-hover:text-emerald-300">{med.brandName}</p>
                        <p className="text-xs text-slate-400">{med.genericFormula} • {med.company?.name}</p>
                      </div>
                      <div className="text-right">
                        <span className="text-xs font-mono font-bold text-emerald-400">TP: Rs. {med.pricing?.tpPerBox}/box</span>
                        <span className="block text-[10px] text-slate-400">1 Ctn = {med.packaging?.boxesPerCarton || 20} Boxes</span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {selectedMedicine && (
              <div className="bg-slate-950 p-4 rounded-xl border border-emerald-500/30 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <div>
                    <span className="text-sm font-bold text-emerald-300">{selectedMedicine.brandName}</span>
                    <span className="text-xs text-slate-400 ml-2">({selectedMedicine.genericFormula})</span>
                  </div>
                  <div className="text-xs font-mono text-slate-400">
                    Packing: 1 Carton = {selectedMedicine.packaging?.boxesPerCarton || 20} Whole Boxes
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-400 uppercase mb-1">
                      Batch (FEFO Earliest First)
                    </label>
                    <select
                      value={selectedBatchId}
                      onChange={(e) => setSelectedBatchId(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white font-mono"
                    >
                      <option value="">FEFO AUTO (Earliest Expiry First)</option>
                      {availableBatches.map(b => (
                        <option key={b._id} value={b._id}>
                          {b.batchNumber} (Exp: {new Date(b.expiryDate).toLocaleDateString()}) - Avail: {b.totalBoxesAvailable} boxes
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-400 uppercase mb-1">TP Rate (Rs/box)</label>
                      <input
                        type="number"
                        value={tpPrice}
                        onChange={(e) => setTpPrice(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono text-white text-right"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-400 uppercase mb-1">Trade Disc %</label>
                      <input
                        type="number"
                        value={discountPercent}
                        onChange={(e) => setDiscountPercent(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono text-white text-right"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Quantity (Whole Boxes)</label>
                    <input
                      ref={boxQtyInputRef}
                      type="number"
                      min="1"
                      value={boxQty}
                      onChange={(e) => setBoxQty(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleAddToCart()}
                      placeholder="e.g. 5 boxes"
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm font-mono text-white text-center"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-emerald-400 uppercase mb-1">Scheme Free Bonus Boxes</label>
                    <input
                      type="number"
                      min="0"
                      value={bonusBoxes}
                      onChange={(e) => setBonusBoxes(e.target.value)}
                      placeholder="e.g. 1 (10+1 free)"
                      className="w-full bg-slate-900 border border-emerald-600/40 rounded-lg px-3 py-2 text-sm font-mono text-emerald-300 text-center"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-800">
                  <div className="text-xs font-mono text-slate-300">
                    Total: <strong className="text-emerald-300">{currentBoxes} Boxes</strong> = <strong className="text-emerald-400 font-bold">Rs. {currentNet.toFixed(2)}</strong>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddToCart}
                    className="px-5 py-2 bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold text-xs rounded-lg flex items-center gap-1.5 transition shadow-md shadow-emerald-500/20"
                  >
                    <Plus className="w-4 h-4" /> Add Item (Enter)
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Invoice Items Grid */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center justify-between">
              <span>Invoice Items ({cartItems.length})</span>
              <span className="font-mono text-slate-300">Subtotal: Rs. {cartNet.toFixed(2)}</span>
            </h3>

            {cartItems.length === 0 ? (
              <div className="text-center py-10 text-slate-500 text-xs">
                No items added to invoice yet. Search medicine and press Enter to add.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400 font-semibold text-[11px]">
                      <th className="py-2 px-2">#</th>
                      <th className="py-2 px-2">Medicine</th>
                      <th className="py-2 px-2">Batch</th>
                      <th className="py-2 px-2 text-right">Boxes</th>
                      <th className="py-2 px-2 text-right">Bonus</th>
                      <th className="py-2 px-2 text-right">TP / Box</th>
                      <th className="py-2 px-2 text-right">Disc</th>
                      <th className="py-2 px-2 text-right">Total</th>
                      <th className="py-2 px-2 text-center">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 font-mono">
                    {cartItems.map((item, idx) => (
                      <tr key={idx} className="hover:bg-slate-800/40">
                        <td className="py-2.5 px-2 text-slate-500">{idx + 1}</td>
                        <td className="py-2.5 px-2 font-sans font-medium text-white">{item.brandName}</td>
                        <td className="py-2.5 px-2 text-teal-300 text-[11px]">{item.batchNumber}</td>
                        <td className="py-2.5 px-2 text-right text-white font-bold">{item.boxes} bx</td>
                        <td className="py-2.5 px-2 text-right text-emerald-400 font-bold">{item.bonusBoxes > 0 ? `+${item.bonusBoxes}` : '-'}</td>
                        <td className="py-2.5 px-2 text-right text-slate-300">Rs. {item.tpPriceBox.toFixed(2)}</td>
                        <td className="py-2.5 px-2 text-right text-slate-400">{item.discountPercent}%</td>
                        <td className="py-2.5 px-2 text-right font-bold text-emerald-400">Rs. {item.lineTotal.toFixed(2)}</td>
                        <td className="py-2.5 px-2 text-center font-sans">
                          <button
                            type="button"
                            onClick={() => handleRemoveFromCart(idx)}
                            className="text-red-400 hover:text-red-300 p-1"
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

        {/* Right Checkout Column */}
        <div className="space-y-6">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-5 shadow-xl">
            <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-emerald-400" /> Payment & Checkout
            </h3>

            <div className="space-y-2.5 text-xs bg-slate-950 p-4 rounded-xl border border-slate-800 font-mono">
              <div className="flex justify-between text-slate-400">
                <span>Gross Total:</span>
                <span>Rs. {cartGross.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-emerald-400">
                <span>Trade Discounts:</span>
                <span>- Rs. {cartDiscount.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-base font-bold text-white border-t border-slate-800 pt-2">
                <span>Net Bill Amount:</span>
                <span className="text-emerald-300">Rs. {cartNet.toFixed(2)}</span>
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-[11px] font-bold text-slate-400 uppercase">Payment Mode</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentMode('credit')}
                  className={`p-2.5 rounded-xl border text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                    paymentMode === 'credit'
                      ? 'bg-purple-600/30 border-purple-500 text-purple-200'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:bg-slate-800'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" /> Credit (Udhaar)
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMode('cash')}
                  className={`p-2.5 rounded-xl border text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                    paymentMode === 'cash'
                      ? 'bg-emerald-600/30 border-emerald-500 text-emerald-200'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:bg-slate-800'
                  }`}
                >
                  <DollarSign className="w-3.5 h-3.5" /> Cash Sale
                </button>
              </div>
            </div>

            {paymentMode === 'credit' && (
              <div>
                <label className="block text-[11px] font-bold text-slate-400 uppercase mb-1">
                  Cash Paid Now (Optional)
                </label>
                <input
                  type="number"
                  value={paidAmount}
                  onChange={(e) => setPaidAmount(e.target.value)}
                  placeholder="Rs. 0"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-2 text-xs font-mono text-white"
                />
              </div>
            )}

            {isCredit && isCreditExceeded && (
              <div className="p-3 bg-red-500/15 border border-red-500/40 rounded-xl space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-bold text-red-400">
                  <AlertTriangle className="w-4 h-4" /> Credit Limit Warning!
                </div>
                <p className="text-[11px] text-red-300">
                  Projected balance: <strong>Rs. {projectedBalance.toLocaleString()}</strong> exceeds limit of <strong>Rs. {creditLimit.toLocaleString()}</strong>.
                </p>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-bold text-slate-400 uppercase mb-1">Invoice Notes</label>
              <textarea
                rows="2"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional remarks..."
                className="w-full bg-slate-950 border border-slate-700 rounded-xl p-2.5 text-xs text-slate-200"
              />
            </div>

            <button
              type="button"
              disabled={loading || cartItems.length === 0}
              onClick={handleGenerateInvoice}
              className="w-full py-3.5 bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-600 hover:from-emerald-600 hover:to-teal-700 text-slate-950 font-black text-sm rounded-xl shadow-xl shadow-emerald-500/20 transition disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {loading ? 'Processing FEFO...' : (
                <>
                  <Printer className="w-4 h-4" /> Save & Print Invoice (A4 / A5)
                </>
              )}
            </button>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Recent Sales Invoices
            </h4>
            <div className="space-y-2">
              {recentBills.map(b => (
                <div
                  key={b._id}
                  className="bg-slate-950 p-2.5 rounded-xl border border-slate-800 flex items-center justify-between text-xs"
                >
                  <div>
                    <p className="font-bold text-white">{b.customer?.storeName || 'Store'}</p>
                    <p className="text-[10px] font-mono text-slate-400">#{b.invoiceNumber} • Rs. {b.netAmount?.toLocaleString()}</p>
                  </div>
                  <button
                    onClick={() => {
                      setPrintedInvoice(b);
                      setIsPrintModalOpen(true);
                    }}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-300"
                    title="Print Invoice"
                  >
                    <Printer className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

        </div>

      </div>

      {/* Quick Add Medical Store Modal */}
      {showQuickStoreModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-md p-6 space-y-4 shadow-2xl">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-emerald-400" /> Quick Add Medical Store
            </h3>

            <form onSubmit={handleQuickAddCustomer} className="space-y-3">
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Store Name</label>
                <input
                  type="text"
                  required
                  value={newStoreName}
                  onChange={(e) => setNewStoreName(e.target.value)}
                  placeholder="e.g. Al-Shifa Pharmacy"
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-xs text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Owner Name</label>
                  <input
                    type="text"
                    value={newOwnerName}
                    onChange={(e) => setNewOwnerName(e.target.value)}
                    placeholder="e.g. Dr. Asif"
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Phone</label>
                  <input
                    type="text"
                    required
                    value={newStorePhone}
                    onChange={(e) => setNewStorePhone(e.target.value)}
                    placeholder="0300-1234567"
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-xs text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Route / Area</label>
                  <input
                    type="text"
                    required
                    value={newStoreRoute}
                    onChange={(e) => setNewStoreRoute(e.target.value)}
                    placeholder="Saddar"
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Credit Limit (Rs)</label>
                  <input
                    type="number"
                    value={newStoreLimit}
                    onChange={(e) => setNewStoreLimit(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-xs font-mono text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Address</label>
                <input
                  type="text"
                  required
                  value={newStoreAddress}
                  onChange={(e) => setNewStoreAddress(e.target.value)}
                  placeholder="Shop #, Street, City"
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-xs text-white"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowQuickStoreModal(false)}
                  className="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs shadow-lg shadow-emerald-600/20"
                >
                  Save & Select Store
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <InvoicePrintModal
        invoice={printedInvoice}
        isOpen={isPrintModalOpen}
        onClose={() => setIsPrintModalOpen(false)}
      />

    </div>
  );
}
