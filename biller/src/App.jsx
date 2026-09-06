import React, { useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import BillerNavbar from './components/BillerNavbar';
import BillerLogin from './pages/BillerLogin';
import BillerRegister from './pages/BillerRegister';
import FastBillingTerminal from './pages/FastBillingTerminal';

function BillerAppContent() {
  const { user, loading } = useAuth();
  const [showRegister, setShowRegister] = useState(false);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="flex items-center space-x-3 text-emerald-400 font-mono text-sm">
          <div className="w-5 h-5 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin"></div>
          <span>Loading Biller POS Terminal...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return showRegister ? (
      <BillerRegister onSwitchToLogin={() => setShowRegister(false)} />
    ) : (
      <BillerLogin onSwitchToRegister={() => setShowRegister(true)} />
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      <BillerNavbar />
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <FastBillingTerminal />
      </main>
      <footer className="border-t border-slate-900 bg-slate-950 py-4 text-center text-xs text-slate-600 font-mono">
        PharmaDistro • Biller / Fast Sales POS Standalone App (Port 5175)
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BillerAppContent />
    </AuthProvider>
  );
}
