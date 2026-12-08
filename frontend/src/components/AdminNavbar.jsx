import React from 'react';
import { HelpCircle, LogOut, Moon, Sun } from 'lucide-react';
import { defaultLogo, useBusinessProfile } from '../context/BusinessProfile';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { Avatar } from './ui';

export default function AdminNavbar({ onShowShortcuts }) {
  const { user, logout } = useAuth();
  const { profile } = useBusinessProfile();
  const { theme, toggleTheme } = useTheme();

  const businessLogo = profile?.logo;
  const businessName = profile?.name || 'PharmaDistro';

  return (
    <header className="sticky top-0 z-40 h-16 border-b border-[var(--border)] bg-[var(--bg-surface)] px-4 sm:px-6 flex items-center justify-between gap-4 shadow-[var(--shadow-sm)]">
      <div className="flex min-w-0 items-center gap-3">
        <img
          src="/pharmadistro.svg"
          alt="PharmaDistro"
          className="h-9 w-9 shrink-0 rounded-lg object-contain"
        />
        {businessLogo && businessLogo !== defaultLogo && (
          <img
            src={businessLogo}
            alt={businessName}
            className="h-9 w-9 shrink-0 rounded-lg object-contain border border-[var(--border)] bg-white p-0.5"
          />
        )}
        <div className="min-w-0">
          <strong className="block truncate text-base font-bold text-[var(--text-primary)] leading-tight">
            {businessName}
          </strong>
          <span className="hidden sm:block text-xs text-[var(--text-muted)]">
            Wholesale Medicine Billing
          </span>
        </div>
      </div>

      <div className="flex min-w-0 items-center gap-2 sm:gap-3">
        {onShowShortcuts && (
          <button
            type="button"
            onClick={onShowShortcuts}
            title="Keyboard shortcuts (?)"
            aria-label="Keyboard shortcuts"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] px-3 text-sm font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <HelpCircle size={17} aria-hidden="true" />
            <span className="hidden md:inline">Shortcuts</span>
            <kbd className="hidden md:inline rounded bg-[var(--bg-surface)] px-1.5 py-0.5 text-xs font-bold border border-[var(--border)]">
              ?
            </kbd>
          </button>
        )}

        <button
          type="button"
          onClick={toggleTheme}
          title={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
          aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
          className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] px-2.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
        >
          {theme === 'light' ? <Moon size={17} aria-hidden="true" /> : <Sun size={17} aria-hidden="true" />}
        </button>

        <div className="hidden sm:flex items-center gap-2.5 pl-1">
          <Avatar name={user?.name || user?.username || 'User'} size="sm" />
          <div className="min-w-0 text-left">
            <p className="truncate text-sm font-semibold text-[var(--text-primary)] leading-tight">
              {user?.name || user?.username}
            </p>
            <p className="text-xs capitalize text-[var(--text-muted)]">{user?.workspaceRole}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={logout}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] px-3 text-sm font-semibold text-[var(--text-secondary)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger-text)] hover:border-[var(--danger)]/30 transition-colors cursor-pointer"
        >
          <LogOut size={16} aria-hidden="true" />
          <span className="hidden sm:inline">Sign out</span>
        </button>
      </div>
    </header>
  );
}
