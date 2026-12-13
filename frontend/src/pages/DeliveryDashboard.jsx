import Period, {pakistanDate} from '../components/Period';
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
  const [range,setRange]=useState({});
  const [sheets, setSheets] = useState([]);
  const [selectedSheet, setSelectedSheet] = useState(null);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const [activeInvoiceItem, setActiveInvoiceItem] = useState(null);
  const [deliveryStatus, setDeliveryStatus] = useState('delivered');
  const [cashCollected, setCashCollected] = useState('');
  const [riderRemarks, setRiderRemarks] = useState('');

  useEffect(() => {
    const c=new AbortController();
    setSelectedSheet(null);setSheets([]);
    fetchDeliverySheets(c.signal);
    return ()=>c.abort();
  }, [range]);

  useEffect(() => {
    if (!activeInvoiceItem) return undefined;
    const onKeyDown = (event) => { if (event.key === 'Escape') setActiveInvoiceItem(null); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeInvoiceItem]);

  const fetchDeliverySheets = async (signal) => {
    setLoading(true);
    try {
      const res = await api.get('/delivery/sheets',{params:range,signal});
      if(signal?.aborted)return;
      if (res.data.success) {
        const list = res.data.data || [];
        setSheets(list);
        // Keep the gate pass the user is viewing selected after a reload.
        setSelectedSheet(previous => list.find(sheet => sheet._id === previous?._id) || list[0] || null);
        setError('');
      }
    } catch (err) {
      if(!signal?.aborted) setError(err.response?.data?.message || 'Could not load delivery sheets. Check the connection and retry.');
    } finally {
      if(!signal?.aborted)setLoading(false);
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
        setError('');
        setMsg(`Delivery updated! Rs. ${cashCollected || 0} synced to Medical Store ledger.`);
        setActiveInvoiceItem(null);
        fetchDeliverySheets();
      }
    } catch (err) {
      setMsg('');
      setError(err.response?.data?.message || 'Failed to update delivery.');
    }
  };

  const invoices = selectedSheet?.invoices || [];
  const completedCount = invoices.filter(i => i.status === 'delivered').length;
  const totalAmountToCollect = selectedSheet?.totalAmountToCollect || 0;
  const totalAmountCollected = selectedSheet?.totalAmountCollected || 0;

  return (
    <div className="space-y-6">
      
      <Period value={range} onApply={setRange}/>
      <div className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-2xl p-5 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-[var(--shadow-md)]">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center border border-[var(--primary)]/30">
            <Truck className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-[var(--text-primary)]">Rider Delivery & Cash Collection</h1>
            <p className="text-xs text-[var(--text-secondary)]">Route-wise gate pass dispatch, order handoff & instant khata recovery</p>
          </div>
        </div>

        {sheets.length > 0 && (
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-[var(--text-secondary)]">Gate Pass:</span>
            <select
              value={selectedSheet?._id || ''}
              onChange={(e) => {
                const s = sheets.find(item => item._id === e.target.value);
                setSelectedSheet(s);
              }}
              className="bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-xl px-3 py-1.5 text-xs text-[var(--primary)] font-mono font-bold"
            >
              {sheets.map(s => (
                <option key={s._id} value={s._id}>
                  #{s.sheetNumber} — {s.routeArea} ({pakistanDate(s.date)})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {msg && (
        <div className="p-3 bg-[var(--success-soft)] border border-[var(--success)]/30 rounded-xl text-xs text-[var(--success-text)] font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 flex-shrink-0" /> {msg}
        </div>
      )}
      {error && (
        <div role="alert" className="p-3 bg-[var(--danger-soft)] border border-[var(--danger)]/30 rounded-xl text-xs text-[var(--danger-text)] font-medium flex items-center gap-2">
          {error}
        </div>
      )}

      {/* Progress Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[var(--bg-surface)] border border-[var(--border)] p-4 rounded-2xl">
          <span className="text-xs font-bold uppercase text-[var(--text-secondary)]">Deliveries Progress</span>
          <p className="text-xl font-bold text-[var(--text-primary)] mt-1">
            {completedCount} <span className="text-xs text-[var(--text-secondary)] font-normal">of {invoices.length} stores completed</span>
          </p>
          <div className="w-full bg-[var(--bg-subtle)] h-1.5 rounded-full mt-2 overflow-hidden">
            <div 
              className="bg-[var(--btn-primary)] h-full rounded-full transition-all"
              style={{ width: `${invoices.length > 0 ? (completedCount / invoices.length) * 100 : 0}%` }}
            ></div>
          </div>
        </div>

        <div className="bg-[var(--bg-surface)] border border-[var(--border)] p-4 rounded-2xl">
          <span className="text-xs font-bold uppercase text-[var(--text-secondary)]">Cash to Collect</span>
          <p className="text-xl font-bold text-[var(--warning-text)] font-mono mt-1">
            Rs. {totalAmountToCollect.toLocaleString()}
          </p>
          <p className="text-[11px] text-[var(--text-muted)]">Total target on this route</p>
        </div>

        <div className="bg-[var(--bg-surface)] border border-[var(--border)] p-4 rounded-2xl">
          <span className="text-xs font-bold uppercase text-[var(--text-secondary)]">Cash Collected in Hand</span>
          <p className="text-xl font-bold text-[var(--success-text)] font-mono mt-1">
            Rs. {totalAmountCollected.toLocaleString()}
          </p>
          <p className="text-[11px] text-[var(--success-text)]">Ready to hand over to cashier</p>
        </div>
      </div>

      {/* Route Delivery List */}
      <div className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] flex items-center gap-2">
            <MapPin className="w-4 h-4 text-[var(--primary)]" /> Route Drop-off Stores ({invoices.length})
          </h3>
          <span className="text-xs font-mono text-[var(--text-secondary)]">
            Route: <strong className="text-[var(--text-primary)]">{selectedSheet?.routeArea}</strong>
          </span>
        </div>

        {loading && !sheets.length ? (
          <p role="status" className="text-xs text-[var(--text-secondary)] text-center py-8">Loading delivery sheets…</p>
        ) : !selectedSheet ? (
          <p className="text-xs text-[var(--text-muted)] text-center py-8">No delivery sheets yet. Create a route gate pass from the Warehouse screen, then it will appear here.</p>
        ) : invoices.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)] text-center py-8">No assigned invoices for this gate pass.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {invoices.map((inv, idx) => {
              const isDelivered = inv.status === 'delivered';
              const isPending = inv.status === 'pending' || inv.status === 'dispatched';

              return (
                <div
                  key={inv._id || idx}
                  className={`p-4 rounded-2xl border transition ${
                    isDelivered
                      ? 'bg-[var(--bg-app)] border-[var(--success)]/30'
                      : 'bg-[var(--bg-app)] border-[var(--border)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[var(--bg-subtle)] text-[var(--primary)] border border-[var(--border-strong)]">
                        #{inv.invoiceNumber}
                      </span>
                      <h4 className="text-sm font-bold text-[var(--text-primary)] mt-1">{inv.storeName}</h4>
                      <p className="text-xs text-[var(--text-secondary)] flex items-center gap-1 mt-0.5">
                        <MapPin className="w-3 h-3 text-[var(--text-muted)] flex-shrink-0" /> {inv.address}
                      </p>
                    </div>

                    <div className="text-right">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                        isDelivered
                          ? 'bg-[var(--success-soft)] text-[var(--success-text)] border border-[var(--success)]/40'
                          : 'bg-[var(--warning-soft)] text-[var(--warning-text)] border border-[var(--warning)]/40'
                      }`}>
                        {inv.status}
                      </span>
                      <p className="text-xs font-mono font-bold text-[var(--text-primary)] mt-1">
                        Rs. {inv.billAmount?.toLocaleString()}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-[var(--border)] flex items-center justify-between text-xs">
                    <div className="flex items-center gap-3">
                      {inv.phone && (
                        <a
                          href={`tel:${inv.phone}`}
                          className="flex items-center gap-1 text-[var(--text-secondary)] hover:text-[var(--primary)] text-[11px]"
                        >
                          <Phone className="w-3 h-3" /> Call Store
                        </a>
                      )}
                      <span className="font-mono text-[var(--text-secondary)] text-[11px]">
                        Collect: <strong className="text-[var(--warning-text)]">Rs. {inv.cashToCollect?.toLocaleString()}</strong>
                      </span>
                    </div>

                    {isPending ? (
                      <button
                        onClick={() => handleOpenActionModal(inv)}
                        className="px-3 py-1.5 bg-[var(--btn-primary)] hover:bg-[var(--btn-primary-hover)] text-white font-bold rounded-lg text-xs flex items-center gap-1 shadow-md"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Mark & Collect
                      </button>
                    ) : (
                      <span className="text-[11px] font-mono text-[var(--success-text)] flex items-center gap-1">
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="delivery-dialog-title"
            className="bg-[var(--bg-surface)] border border-[var(--border-strong)] rounded-2xl w-full max-w-md p-6 space-y-4 shadow-[var(--shadow-lg)]">
            <h3 id="delivery-dialog-title" className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
              <Truck className="w-4 h-4 text-[var(--primary)]" /> Delivery Status & Cash Entry
            </h3>

            <div className="bg-[var(--bg-app)] p-3 rounded-xl border border-[var(--border)] text-xs space-y-1">
              <p className="font-bold text-[var(--primary)]">{activeInvoiceItem.storeName}</p>
              <p className="text-[var(--text-secondary)]">Invoice: #{activeInvoiceItem.invoiceNumber} | Bill: Rs. {activeInvoiceItem.billAmount?.toLocaleString()}</p>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-[var(--text-secondary)] mb-1">Status</label>
              <select
                value={deliveryStatus}
                onChange={(e) => setDeliveryStatus(e.target.value)}
                className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-xl px-3 py-2 text-xs text-[var(--text-primary)]"
              >
                <option value="delivered">Delivered Successfully</option>
                <option value="partial">Partial Delivery (Part Return)</option>
                <option value="cancelled">Store Closed / Rescheduled</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-[var(--text-secondary)] mb-1">
                Cash Collected from Store (Rs.)
              </label>
              <input
                type="number"
                value={cashCollected}
                onChange={(e) => setCashCollected(e.target.value)}
                className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-xl px-3 py-2 text-xs font-mono text-[var(--text-primary)]"
              />
              <p className="text-[10px] text-[var(--text-muted)] mt-1">This cash amount will be automatically credited to customer's ledger.</p>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-[var(--text-secondary)] mb-1">Rider Notes</label>
              <input
                type="text"
                value={riderRemarks}
                onChange={(e) => setRiderRemarks(e.target.value)}
                placeholder="e.g., Received by Counter Manager Asif"
                className="w-full bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-xl px-3 py-2 text-xs text-[var(--text-primary)]"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setActiveInvoiceItem(null)}
                className="px-4 py-2 bg-[var(--bg-subtle)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] rounded-xl text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleUpdateStatus}
                className="px-4 py-2 bg-[var(--btn-primary)] hover:bg-[var(--btn-primary-hover)] text-white font-bold rounded-xl text-xs shadow-lg shadow-[var(--shadow-md)]"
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
