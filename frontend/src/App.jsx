import React, { useEffect, useState } from 'react';
import StaffWorkspace from './pages/StaffWorkspace';
import { BusinessProfileProvider } from './context/BusinessProfile';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import AdminNavbar from './components/AdminNavbar';
import AdminLogin from './pages/AdminLogin';
import AdminDashboard from './pages/AdminDashboard';
import ShortcutsModal from './components/ShortcutsModal';
import QuickTour from './components/QuickTour';

const TOUR_KEY = 'pharmadistro_tour_seen';

function Workspace() {
  const { user, loading } = useAuth();
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showTour, setShowTour] = useState(false);

  useEffect(() => {
    if (user && user.workspaceRole === 'owner') {
      try {
        if (!localStorage.getItem(TOUR_KEY)) {
          setShowTour(true);
        }
      } catch {
        // ignore
      }
    }
  }, [user]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === '?' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
        e.preventDefault();
        setShowShortcuts((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const finishTour = () => {
    setShowTour(false);
    try {
      localStorage.setItem(TOUR_KEY, '1');
    } catch {
      // ignore
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--bg-app)] flex items-center justify-center">
        <div className="flex items-center gap-3 text-[var(--primary)] font-semibold text-base">
          <div className="w-5 h-5 border-2 border-[var(--primary)] border-t-transparent rounded-full animate-spin" />
          <span>Loading PharmaDistro…</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AdminLogin />;
  }

  return (
    <BusinessProfileProvider>
      <div className="min-h-screen bg-[var(--bg-app)] text-[var(--text-primary)]">
        <AdminNavbar onShowShortcuts={() => setShowShortcuts(true)} />
        <main>
          {user.workspaceRole === 'owner' ? (
            <AdminDashboard />
          ) : (
            <StaffWorkspace role={user.workspaceRole} />
          )}
        </main>
        <ShortcutsModal isOpen={showShortcuts} onClose={() => setShowShortcuts(false)} />
        <QuickTour isOpen={showTour} onFinish={finishTour} />
      </div>
    </BusinessProfileProvider>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <Workspace />
      </AuthProvider>
    </ThemeProvider>
  );
}
