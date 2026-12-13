import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, HelpCircle, LogOut, Moon, Sun } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { Avatar } from './ui';
import Brand from './Brand';
import { workspacePaths } from '../workspaceRoutes.js';
import { followWorkspaceLink } from '../useWorkspaceLocation.js';

const systemLinks = [
  ['users', 'Staff Accounts'],
  ['import', 'Import Data'],
  ['backups', 'Backups'],
  ['audit', 'Audit Log'],
  ['settings', 'Business Settings']
];

export default function AdminNavbar({ navigationRef, onShowShortcuts }) {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onPointerDown = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) setMenuOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  const displayName = user?.name || user?.username || 'User';
  const roleLabel = user?.workspaceRole === 'owner' ? 'Owner' : user?.workspaceRole || 'Staff';

  return (
    <header className="shell-header">
      <Brand className="workspace-header-brand" />
      <div className="workspace-header-navigation" ref={navigationRef} />

      <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
        {onShowShortcuts && (
          <button
            type="button"
            onClick={onShowShortcuts}
            title="Keyboard shortcuts (?)"
            aria-label="Keyboard shortcuts"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-lg border border-transparent px-2 text-sm font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--border)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <HelpCircle size={17} aria-hidden="true" />
            <span className="hidden xl:inline">Shortcuts</span>
          </button>
        )}

        <button
          type="button"
          onClick={toggleTheme}
          title={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
          aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-transparent px-2 text-[var(--text-secondary)] transition-colors hover:border-[var(--border)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
        >
          {theme === 'light' ? <Moon size={17} aria-hidden="true" /> : <Sun size={17} aria-hidden="true" />}
        </button>

        <div className="mx-1 hidden h-6 w-px bg-[var(--border)] sm:block" aria-hidden="true" />

        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label="Account options"
            aria-expanded={menuOpen}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center gap-2 rounded-lg border border-transparent p-1 transition-colors hover:border-[var(--border)] hover:bg-[var(--bg-subtle)] cursor-pointer sm:pr-2"
          >
            <Avatar name={displayName} size="sm" />
            <span className="hidden min-w-0 text-left sm:block">
              <span className="block max-w-[10rem] truncate text-sm font-semibold leading-tight text-[var(--text-primary)]">
                {displayName}
              </span>
              <span className="block text-[11px] font-medium capitalize text-[var(--text-muted)]">
                {roleLabel}
              </span>
            </span>
            <ChevronDown
              size={15}
              aria-hidden="true"
              className={`hidden shrink-0 text-[var(--text-muted)] transition-transform sm:block ${menuOpen ? 'rotate-180' : ''}`}
            />
          </button>

          {menuOpen && (
            <div
              className="absolute right-0 top-[calc(100%+0.5rem)] w-60 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-1.5 shadow-[var(--shadow-lg)]"
            >
              <div className="px-3 py-2">
                <p className="truncate text-sm font-semibold text-[var(--text-primary)]">{displayName}</p>
                <p className="truncate text-xs text-[var(--text-muted)]">
                  {user?.email || user?.username || roleLabel}
                </p>
              </div>
              {user?.workspaceRole === 'owner' && systemLinks.map(([key, label]) => (
                <a key={key} href={workspacePaths[key]} onClick={event => {
                  followWorkspaceLink(event);
                  setMenuOpen(false);
                }} className="flex min-h-[44px] items-center rounded-lg px-3 py-2 text-sm font-semibold hover:bg-[var(--bg-subtle)]">
                  {label}
                </a>
              ))}
              <div className="my-1 h-px bg-[var(--border)]" />
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  logout();
                }}
                className="flex w-full min-h-[44px] items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-semibold text-[var(--danger-text)] transition-colors hover:bg-[var(--danger-soft)] cursor-pointer"
              >
                <LogOut size={16} aria-hidden="true" />
                Sign out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
