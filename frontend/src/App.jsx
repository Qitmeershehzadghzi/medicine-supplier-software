import StaffWorkspace from './pages/StaffWorkspace';
import { BusinessProfileProvider } from './context/BusinessProfile';
import React from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import AdminNavbar from './components/AdminNavbar';
import AdminLogin from './pages/AdminLogin';
import AdminDashboard from './pages/AdminDashboard';

function Workspace() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="flex items-center space-x-3 text-purple-400 font-mono text-sm">
          <div className="w-5 h-5 border-2 border-purple-400 border-t-transparent rounded-full animate-spin"></div>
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
    <div className="workspace-app">
      <AdminNavbar />
      <main >
        {user.workspaceRole === 'owner' ? <AdminDashboard /> : <StaffWorkspace role={user.workspaceRole} /> }
      </main>
    </div>
    </BusinessProfileProvider>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Workspace />
    </AuthProvider>
  );
}
