import React from 'react';
import { useAuth } from '../context/AuthContext';
import { Truck, LogOut, ShieldCheck, Receipt, Warehouse } from 'lucide-react';

export default function DeliveryNavbar() {
  const { user, logout } = useAuth();

  return (
    <header className="bg-slate-900 border-b border-slate-800 sticky top-0 z-40 shadow-lg">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-500 flex items-center justify-center shadow-md shadow-blue-600/30">
              <Truck className="w-6 h-6 text-white" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="font-extrabold text-lg tracking-tight bg-gradient-to-r from-blue-400 via-indigo-300 to-cyan-400 bg-clip-text text-transparent">
                  PharmaDistro Rider
                </span>
                <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-blue-950 text-blue-300 border border-blue-500/30">
                  Rider Hub (Port 5177)
                </span>
              </div>
              <p className="text-xs text-slate-400">Route Gate Pass & Real-Time Cash Collection</p>
            </div>
          </div>

          {/* Quick 1-Click Role Switcher */}
          <div className="hidden md:flex items-center bg-slate-950 p-1 rounded-xl border border-slate-800 space-x-1">
            <span className="text-[10px] font-bold uppercase text-slate-500 px-2">Switch Portal:</span>
            <a
              href="http://localhost:5174"
              target="_blank"
              rel="noreferrer"
              className="px-2.5 py-1 rounded-lg text-xs font-medium text-slate-400 hover:text-purple-400 hover:bg-slate-800 transition flex items-center gap-1"
            >
              <ShieldCheck className="w-3 h-3" /> Admin (:5174)
            </a>
            <a
              href="http://localhost:5175"
              target="_blank"
              rel="noreferrer"
              className="px-2.5 py-1 rounded-lg text-xs font-medium text-slate-400 hover:text-emerald-400 hover:bg-slate-800 transition flex items-center gap-1"
            >
              <Receipt className="w-3 h-3" /> Biller POS (:5175)
            </a>
            <a
              href="http://localhost:5176"
              target="_blank"
              rel="noreferrer"
              className="px-2.5 py-1 rounded-lg text-xs font-medium text-slate-400 hover:text-amber-400 hover:bg-slate-800 transition flex items-center gap-1"
            >
              <Warehouse className="w-3 h-3" /> Warehouse (:5176)
            </a>
            <a
              href="http://localhost:5177"
              className="px-2.5 py-1 rounded-lg text-xs font-bold bg-blue-600/30 text-blue-300 border border-blue-500/40 flex items-center gap-1"
            >
              🛵 Delivery
            </a>
          </div>

          <div className="flex items-center space-x-4">
            <div className="text-right">
              <p className="text-xs font-bold text-blue-200">{user?.name}</p>
              <p className="text-[10px] text-slate-400">@{user?.username} • Delivery Rider</p>
            </div>
            <button
              onClick={logout}
              title="Logout"
              className="p-2 rounded-xl text-slate-400 hover:text-red-400 hover:bg-slate-800 transition border border-slate-800"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>

        </div>
      </div>
    </header>
  );
}
