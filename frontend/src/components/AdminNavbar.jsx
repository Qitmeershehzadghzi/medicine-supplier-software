import { LogOut } from 'lucide-react';
import { defaultLogo, useBusinessProfile } from '../context/BusinessProfile';
import { useAuth } from '../context/AuthContext';

export default function AdminNavbar() {
  const { user, logout } = useAuth();
  const { profile } = useBusinessProfile();

  return (
    <header className="workspace-topbar">
      <div className="flex min-w-0 items-center gap-3">
        <img src={profile?.logo || defaultLogo} alt="" className="h-9 w-9 shrink-0 rounded-lg object-contain" />
        <strong className="truncate">{profile?.name || 'PharmaDistro'}</strong>
      </div>
      <div className="flex min-w-0 items-center gap-4">
        <div className="hidden min-w-0 text-right sm:block">
          <p className="truncate text-sm font-semibold">{user?.name || user?.username}</p>
          <p className="text-xs capitalize text-slate-400">{user?.workspaceRole}</p>
        </div>
        <button type="button" onClick={logout} className="shrink-0"><LogOut size={16} aria-hidden="true" /> Sign out</button>
      </div>
    </header>
  );
}
