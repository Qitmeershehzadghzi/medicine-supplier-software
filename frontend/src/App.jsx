import React, { lazy, Suspense, useEffect, useState } from 'react';
import { BusinessProfileProvider } from './context/BusinessProfile';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import AdminNavbar from './components/AdminNavbar';
import ErrorBoundary from './components/ErrorBoundary';
import AdminLogin from './pages/AdminLogin';
import ShortcutsModal from './components/ShortcutsModal';
import QuickTour from './components/QuickTour';
import { nextWorkspacePath, screenForPath } from './workspaceRoutes.js';
import { navigateWorkspace, useWorkspaceLocation } from './useWorkspaceLocation.js';

const AdminDashboard = lazy(() => import('./pages/AdminDashboard'));
const StaffWorkspace = lazy(() => import('./pages/StaffWorkspace'));

function Redirect({ to }) {
  useEffect(() => { navigateWorkspace(to, { replace: true }); }, [to]);
  return null;
}

function Workspace() {
  const { user, loading } = useAuth();
  const location = new URL(useWorkspaceLocation(), window.location.origin);
  const [headerNavigation, setHeaderNavigation] = useState(null);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showTour, setShowTour] = useState(false);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === '?' && !document.querySelector('dialog[open], [aria-modal="true"]') && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
        e.preventDefault();
        setShowShortcuts((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--bg-app)] flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <img src="/pharmadistro.svg" alt="" className="h-14 w-14 rounded-2xl shadow-[var(--shadow-md)]" />
          <div className="flex items-center gap-2.5 text-sm font-semibold text-[var(--text-secondary)]">
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-[var(--primary)] border-t-transparent" />
            <span>Opening your workspace…</span>
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    if (location.pathname === '/login') return <AdminLogin />;
    const next = location.pathname === '/' ? '' : '?next=' + encodeURIComponent(location.pathname + location.search);
    return <Redirect to={'/login' + next} />;
  }

  if (location.pathname === '/login') {
    const next = new URLSearchParams(location.search).get('next');
    return <Redirect to={nextWorkspacePath(next, user.workspaceRole)} />;
  }
  const screen = screenForPath(location.pathname, user.workspaceRole);
  if (!screen) return <Redirect to="/home" />;

  return (
    <BusinessProfileProvider>
      <div className="min-h-screen bg-[var(--bg-app)] text-[var(--text-primary)]">
        <AdminNavbar navigationRef={setHeaderNavigation} onShowShortcuts={() => setShowShortcuts(true)} />
        <main>
          <ErrorBoundary key={screen}>
            <Suspense fallback={<p role="status" className="p-5 text-[var(--text-secondary)]">Opening your workspace…</p>}>
              {user.workspaceRole === 'owner' ? (
                <AdminDashboard headerNavigation={headerNavigation} activeTab={screen} query={location.searchParams} onShowTour={() => setShowTour(true)} />
              ) : (
                <StaffWorkspace headerNavigation={headerNavigation} role={user.workspaceRole} tab={screen} query={location.searchParams} />
              )}
            </Suspense>
          </ErrorBoundary>
        </main>
        <ShortcutsModal isOpen={showShortcuts} onClose={() => setShowShortcuts(false)} />
        {showTour && <QuickTour isOpen onFinish={() => setShowTour(false)} />}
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
