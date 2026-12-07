import React, { useState, useEffect } from 'react';
import api from '../api/client';
import { 
  Truck, 
  MapPin, 
  Phone, 
  CheckCircle2, 
  Clock, 
  DollarSign
} from 'lucide-react';

export default function DeliveryDashboard() {
  const [sheets, setSheets] = useState([]);
  const [selectedSheet, setSelectedSheet] = useState(null);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState('');

  const [activeInvoiceItem, setActiveInvoiceItem] = useState(null);
  const [deliveryStatus, setDeliveryStatus] = useState('delivered');
  const [cashCollected, setCashCollected] = useState('');
  const [riderRemarks, setRiderRemarks] = useState('');

  useEffect(() => {
    fetchDeliverySheets();
  }, []);

  const fetchDeliverySheets = async () => {
    setLoading(true);
    try {
      const res = await api.get('/delivery/sheets');
      if (res.data.success) {
        setSheets(res.data.data);
        if (res.data.data.length > 0) {
          setSelectedSheet(res.data.data[0]);
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenActionModal = (inv) => {
    setActiveInvoiceItem(inv);
    setDeliveryStatus('delivered');
    setCashCollected(inv.cashToCollect || 0);
    setRiderRemarks('');
  };

  const handleUpdateStatus = async () => {
    if (!selectedSheet || !activeInvoiceItem) return;

    try {
      const res = await api.put(
        `/delivery/sheets/${selectedSheet._id}/items/${activeInvoiceItem._id}`,
        {
          status: deliveryStatus,
          cashCollected: Number(cashCollected) || 0,
          remarks: riderRemarks
        }
      );

      if (res.data.success) {
        setMsg(`Delivery updated! Rs. ${cashCollected || 0} synced to Medical Store ledger.`);
        setActiveInvoiceItem(null);
        fetchDeliverySheets();
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update delivery');
    }
  };

  const invoices = selectedSheet?.invoices || [];
  const completedCount = invoices.filter(i => i.status === 'delivered').length;
  const totalAmountToCollect = selectedSheet?.totalAmountToCollect || 0;
  const totalAmountCollected = selectedSheet?.totalAmountCollected || 0;

  return (
    <div className="space-y-6">
      
      {/* Top Banner */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-xl">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-blue-500/20 text-blue-400 flex items-center justify-center border border-blue-500/30">
            <Truck className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-black text-white">Rider Delivery & Cash Collection</h1>
            <p className="text-xs text-slate-400">Route-wise gate pass dispatch, order handoff & instant khata recovery</p>
          </div>
        </div>

        {sheets.length > 0 && (
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-400">Gate Pass:</span>
            <select
              value={selectedSheet?._id || ''}
              onChange={(e) => {
                const s = sheets.find(item => item._id === e.target.value);
                setSelectedSheet(s);
              }}
              className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-blue-300 font-mono font-bold"
            >
              {sheets.map(s => (
                <option key={s._id} value={s._id}>
                  #{s.sheetNumber} — {s.routeArea} ({new Date(s.date).toLocaleDateString()})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {msg && (
        <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-xs text-emerald-400 font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 flex-shrink-0" /> {msg}
        </div>
      )}

      {/* Progress Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl">
          <span className="text-xs font-bold uppercase text-slate-400">Deliveries Progress</span>
          <p className="text-xl font-black text-white mt-1">
            {completedCount} <span className="text-xs text-slate-400 font-normal">of {invoices.length} stores completed</span>
          </p>
          <div className="w-full bg-slate-800 h-1.5 rounded-full mt-2 overflow-hidden">
            <div 
              className="bg-blue-500 h-full rounded-full transition-all"
              style={{ width: `${invoices.length > 0 ? (completedCount / invoices.length) * 100 : 0}%` }}
            ></div>
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl">
          <span className="text-xs font-bold uppercase text-slate-400">Cash to Collect</span>
          <p className="text-xl font-black text-amber-300 font-mono mt-1">
            Rs. {totalAmountToCollect.toLocaleString()}
          </p>
          <p className="text-[11px] text-slate-500">Total target on this route</p>
        </div>

        <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl">
          <span className="text-xs font-bold uppercase text-slate-400">Cash Collected in Hand</span>
          <p className="text-xl font-black text-emerald-400 font-mono mt-1">
            Rs. {totalAmountCollected.toLocaleString()}
          </p>
          <p className="text-[11px] text-emerald-500/80">Ready to hand over to cashier</p>
        </div>
      </div>

      {/* Route Delivery List */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
            <MapPin className="w-4 h-4 text-blue-400" /> Route Drop-off Stores ({invoices.length})
          </h3>
          <span className="text-xs font-mono text-slate-400">
            Route: <strong className="text-white">{selectedSheet?.routeArea}</strong>
          </span>
        </div>

        {invoices.length === 0 ? (
          <p className="text-xs text-slate-500 text-center py-8">No assigned invoices for this gate pass.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {invoices.map((inv, idx) => {
              const isDelivered = inv.status === 'delivered';
              const isPending = inv.status === 'pending' || inv.status === 'dispatched';

              return (
                <div
                  key={idx}
                  className={`p-4 rounded-2xl border transition ${
                    isDelivered
                      ? 'bg-slate-950/60 border-emerald-500/30'
                      : 'bg-slate-950 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 text-blue-300 border border-slate-700">
                        #{inv.invoiceNumber}
                      </span>
                      <h4 className="text-sm font-bold text-white mt-1">{inv.storeName}</h4>
                      <p className="text-xs text-slate-400 flex items-center gap-1 mt-0.5">
                        <MapPin className="w-3 h-3 text-slate-500 flex-shrink-0" /> {inv.address}
                      </p>
                    </div>

                    <div className="text-right">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                        isDelivered
                          ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                          : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                      }`}>
                        {inv.status}
                      </span>
                      <p className="text-xs font-mono font-bold text-white mt-1">
                        Rs. {inv.billAmount?.toLocaleString()}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-3">
                      {inv.phone && (
                        <a
                          href={`tel:${inv.phone}`}
                          className="flex items-center gap-1 text-slate-400 hover:text-blue-300 text-[11px]"
                        >
                          <Phone className="w-3 h-3" /> Call Store
                        </a>
                      )}
                      <span className="font-mono text-slate-400 text-[11px]">
                        Collect: <strong className="text-amber-300">Rs. {inv.cashToCollect?.toLocaleString()}</strong>
                      </span>
                    </div>

                    {isPending ? (
                      <button
                        onClick={() => handleOpenActionModal(inv)}
                        className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-xs flex items-center gap-1 shadow-md"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Mark & Collect
                      </button>
                    ) : (
                      <span className="text-[11px] font-mono text-emerald-400 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Collected: Rs. {inv.cashCollected?.toLocaleString()}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Action Modal */}
      {activeInvoiceItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-md p-6 space-y-4 shadow-2xl">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Truck className="w-4 h-4 text-blue-400" /> Delivery Status & Cash Entry
            </h3>

            <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 text-xs space-y-1">
              <p className="font-bold text-blue-300">{activeInvoiceItem.storeName}</p>
              <p className="text-slate-400">Invoice: #{activeInvoiceItem.invoiceNumber} | Bill: Rs. {activeInvoiceItem.billAmount?.toLocaleString()}</p>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">Status</label>
              <select
                value={deliveryStatus}
                onChange={(e) => setDeliveryStatus(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
              >
                <option value="delivered">Delivered Successfully</option>
                <option value="partial">Partial Delivery (Part Return)</option>
                <option value="cancelled">Store Closed / Rescheduled</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">
                Cash Collected from Store (Rs.)
              </label>
              <input
                type="number"
                value={cashCollected}
                onChange={(e) => setCashCollected(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-white"
              />
              <p className="text-[10px] text-slate-500 mt-1">This cash amount will be automatically credited to customer's ledger.</p>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">Rider Notes</label>
              <input
                type="text"
                value={riderRemarks}
                onChange={(e) => setRiderRemarks(e.target.value)}
                placeholder="e.g., Received by Counter Manager Asif"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setActiveInvoiceItem(null)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleUpdateStatus}
                className="px-4 py-2 bg-gradient-to-r from-blue-500 to-indigo-600 hover:from-blue-600 hover:to-indigo-700 text-white font-bold rounded-xl text-xs shadow-lg shadow-blue-500/20"
              >
                Save & Update Ledger
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
