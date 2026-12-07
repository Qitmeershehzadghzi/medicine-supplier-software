import React from 'react';
import { Printer, X } from 'lucide-react';

export default function InvoicePrintModal({ invoice, isOpen, onClose }) {
  if (!isOpen || !invoice) return null;

  const handlePrint = () => {
    window.print();
  };

  const customer = invoice.customer || {};
  const items = invoice.items || [];
  const biller = invoice.biller || {};

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-4xl shadow-2xl overflow-hidden my-8">
        
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-slate-800 border-b border-slate-700 no-print">
          <div className="flex items-center gap-2">
            <Printer className="w-5 h-5 text-emerald-400" />
            <h2 className="text-base font-bold text-white">Wholesale Tax Invoice Print Preview</h2>
            <span className="text-xs px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-mono">
              #{invoice.invoiceNumber}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={handlePrint}
              className="px-4 py-2 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-slate-950 font-bold rounded-lg shadow-lg flex items-center gap-2 transition"
            >
              <Printer className="w-4 h-4" /> Print (A4 / A5)
            </button>
            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-700 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Paper Body */}
        <div id="printable-invoice" className="p-8 bg-white text-slate-900 font-sans text-xs">
          
          <div className="border-b-2 border-slate-900 pb-4 mb-4 flex justify-between items-start">
            <div>
              <h1 className="text-2xl font-black tracking-tight text-slate-950 uppercase">
                AL-RAZI PHARMA DISTRIBUTORS
              </h1>
              <p className="text-xs font-semibold text-slate-600">Authorized Wholesale Medicine & Healthcare Suppliers</p>
              <p className="text-[11px] text-slate-500">Main Medicine Market, Saddar Commercial Area, Karachi</p>
              <p className="text-[11px] text-slate-500">Phone: 021-35678901 / 0300-1234567 | Drug License: <strong className="text-slate-800">DL-KHI-WHOLESALE-2024-09</strong></p>
            </div>
            <div className="text-right">
              <div className="inline-block bg-slate-900 text-white px-3 py-1 font-bold rounded text-xs uppercase mb-1">
                WHOLESALE TAX INVOICE
              </div>
              <p className="font-mono font-bold text-sm text-slate-900">INV #: {invoice.invoiceNumber}</p>
              <p className="text-slate-600">Date: {new Date(invoice.invoiceDate || Date.now()).toLocaleDateString()}</p>
              <p className="text-slate-600">Payment Mode: <strong className="uppercase text-slate-900">{invoice.paymentMode || 'CREDIT'}</strong></p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 bg-slate-50 border border-slate-200 rounded-lg p-3 mb-4 text-xs">
            <div>
              <p className="text-[10px] uppercase font-bold text-slate-400">Billed To (Medical Store):</p>
              <p className="text-sm font-bold text-slate-900">{customer.storeName || 'Medical Store'}</p>
              <p className="text-slate-700">Proprietor: <span className="font-medium">{customer.ownerName || '-'}</span> | Phone: {customer.phone || '-'}</p>
              <p className="text-slate-600">Address: {customer.address || '-'}</p>
            </div>
            <div className="border-l border-slate-200 pl-4">
              <p className="text-[10px] uppercase font-bold text-slate-400">Delivery & License Details:</p>
              <p className="text-slate-700">Route Area: <strong className="text-slate-900">{customer.routeArea || 'Direct'}</strong></p>
              <p className="text-slate-700">Pharmacy Drug License: <strong className="text-slate-900">{customer.drugLicenseNo || 'DL-PENDING'}</strong></p>
              <p className="text-slate-700">Biller / Operator: <span className="font-medium">{biller.name || 'Sales Counter'}</span></p>
            </div>
          </div>

          <table className="w-full border-collapse border border-slate-300 text-left mb-4">
            <thead>
              <tr className="bg-slate-100 text-slate-800 text-[11px] font-bold border-b border-slate-300">
                <th className="p-1.5 border-r border-slate-300 w-8 text-center">#</th>
                <th className="p-1.5 border-r border-slate-300">Medicine / Brand Name</th>
                <th className="p-1.5 border-r border-slate-300 w-20">Batch #</th>
                <th className="p-1.5 border-r border-slate-300 w-20">Expiry</th>
                <th className="p-1.5 border-r border-slate-300 text-right w-16">Qty (Boxes)</th>
                <th className="p-1.5 border-r border-slate-300 text-right w-16">TP / Box</th>
                <th className="p-1.5 border-r border-slate-300 text-right w-14">Disc%</th>
                <th className="p-1.5 text-right w-24">Net Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-[11px]">
              {items.map((item, idx) => {
                const med = item.medicine || {};
                const bonus = Number(item.bonusBoxes) || 0;

                return (
                  <tr key={idx} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}>
                    <td className="p-1.5 border-r border-slate-200 text-center">{idx + 1}</td>
                    <td className="p-1.5 border-r border-slate-200 font-semibold">
                      {med.brandName || 'Medicine'}
                      {med.genericFormula && (
                        <span className="block text-[10px] font-normal text-slate-500">
                          ({med.genericFormula})
                        </span>
                      )}
                    </td>
                    <td className="p-1.5 border-r border-slate-200 font-mono text-[10px]">{item.batchNumber}</td>
                    <td className="p-1.5 border-r border-slate-200 text-[10px]">
                      {new Date(item.expiryDate).toLocaleDateString(undefined, { month: '2-digit', year: '2-digit' })}
                    </td>
                    <td className="p-1.5 border-r border-slate-200 text-right font-semibold">
                      {Number(item.quantityBoxes) || 0}{bonus > 0 ? ` + ${bonus} free` : ''}
                    </td>
                    <td className="p-1.5 border-r border-slate-200 text-right font-mono">Rs. {Number(item.tpPriceBox).toFixed(2)}</td>
                    <td className="p-1.5 border-r border-slate-200 text-right font-mono">{item.discountPercent || 0}%</td>
                    <td className="p-1.5 text-right font-bold text-slate-900 font-mono">Rs. {Number(item.lineTotal).toFixed(2)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <div className="flex justify-between items-start border-t border-slate-300 pt-3">
            <div className="w-1/2 text-[10px] text-slate-500 space-y-1">
              <p className="font-bold text-slate-700">Terms & Conditions:</p>
              <p>1. Goods once sold will not be returned unless expired within claim policy period.</p>
              <p>2. Breakage / leakage during transit must be reported within 24 hours.</p>
              <p>3. Payments over due date are subject to distributor credit policy.</p>
            </div>
            <div className="w-72 bg-slate-50 p-3 rounded border border-slate-200 text-right space-y-1.5">
              <div className="flex justify-between text-slate-600">
                <span>Gross Total:</span>
                <span className="font-mono font-semibold">Rs. {Number(invoice.grossAmount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
              </div>
              <div className="flex justify-between text-emerald-700">
                <span>Discount Allowed:</span>
                <span className="font-mono font-semibold">- Rs. {Number(invoice.totalDiscountAmount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
              </div>
              <div className="flex justify-between text-base font-black text-slate-950 border-t border-slate-300 pt-1.5">
                <span>Net Payable:</span>
                <span className="font-mono text-emerald-800">Rs. {Number(invoice.netAmount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
              </div>
            </div>
          </div>

          <div className="mt-12 pt-6 border-t border-slate-300 grid grid-cols-3 text-center text-xs text-slate-600">
            <div>
              <div className="border-t border-dotted border-slate-400 w-36 mx-auto mb-1"></div>
              <p className="font-semibold">Prepared By (Biller)</p>
            </div>
            <div>
              <div className="border-t border-dotted border-slate-400 w-36 mx-auto mb-1"></div>
              <p className="font-semibold">Warehouse / Dispatcher</p>
            </div>
            <div>
              <div className="border-t border-dotted border-slate-400 w-36 mx-auto mb-1"></div>
              <p className="font-semibold">Customer Receiver Stamp</p>
            </div>
          </div>

        </div>

      </div>
    </div>
  );
}
