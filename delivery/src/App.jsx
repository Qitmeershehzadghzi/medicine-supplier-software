import React, { useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import DeliveryNavbar from './components/DeliveryNavbar';
import DeliveryLogin from './pages/DeliveryLogin';
import DeliveryRegister from './pages/DeliveryRegister';
import DeliveryDashboard from './pages/DeliveryDashboard';

function DeliveryAppContent() {
  const { user, loading } = useAuth();
  const [showRegister, setShowRegister] = useState(false);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="flex items-center space-x-3 text-blue-400 font-mono text-sm">
          <div className="w-5 h-5 border-2 border-blue-400 border-t-transparent rounded-full animate-spin"></div>
          <span>Loading Rider Delivery Portal...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return showRegister ? (
      <DeliveryRegister onSwitchToLogin={() => setShowRegister(false)} />
    ) : (
      <DeliveryLogin onSwitchToRegister={() => setShowRegister(true)} />
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      <DeliveryNavbar />
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <DeliveryDashboard />
      </main>
      <footer className="border-t border-slate-900 bg-slate-950 py-4 text-center text-xs text-slate-600 font-mono">
        PharmaDistro • Rider Delivery & Recovery Standalone App (Port 5177)
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <DeliveryAppContent />
    </AuthProvider>
  );
}
