import React, { useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import WarehouseNavbar from './components/WarehouseNavbar';
import WarehouseLogin from './pages/WarehouseLogin';
import WarehouseRegister from './pages/WarehouseRegister';
import WarehouseDashboard from './pages/WarehouseDashboard';

function WarehouseAppContent() {
  const { user, loading } = useAuth();
  const [showRegister, setShowRegister] = useState(false);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="flex items-center space-x-3 text-amber-400 font-mono text-sm">
          <div className="w-5 h-5 border-2 border-amber-400 border-t-transparent rounded-full animate-spin"></div>
          <span>Loading Warehouse Portal...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return showRegister ? (
      <WarehouseRegister onSwitchToLogin={() => setShowRegister(false)} />
    ) : (
      <WarehouseLogin onSwitchToRegister={() => setShowRegister(true)} />
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      <WarehouseNavbar />
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <WarehouseDashboard />
      </main>
      <footer className="border-t border-slate-900 bg-slate-950 py-4 text-center text-xs text-slate-600 font-mono">
        PharmaDistro • Warehouse & Stock Standalone App (Port 5176)
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <WarehouseAppContent />
    </AuthProvider>
  );
}
