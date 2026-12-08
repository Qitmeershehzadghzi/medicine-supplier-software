import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Menu, Settings, X } from 'lucide-react';

/**
 * Clean 7-item main navigation + collapsed "More / Settings" drawer.
 */
export default function WorkspaceLayout({
  primaryNav = [],
  moreNav = [],
  active,
  onSelect,
  title,
  action,
  children,
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(() =>
    moreNav.some((item) => item.key === active)
  );

  const allItems = [...primaryNav, ...moreNav];
  const current = allItems.find((item) => item.key === active);
  const pageTitle = title || current?.label || 'PharmaDistro';

  function navigate(key) {
    onSelect(key);
    setMobileOpen(false);
    window.scrollTo({ top: 0 });
  }

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[var(--bg-app)] text-[var(--text-primary)]">
      {/* Mobile/Tablet Menu Bar */}
      <div className="lg:hidden flex items-center justify-between border-b border-[var(--border)] bg-[var(--bg-surface)] px-4 py-2.5">
        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          aria-expanded={mobileOpen}
          aria-controls="main-sidebar-nav"
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] px-3.5 text-sm font-semibold text-[var(--text-primary)] cursor-pointer"
        >
          {mobileOpen ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
          <span>Menu</span>
        </button>
        <span className="text-sm font-bold text-[var(--text-primary)] truncate">{pageTitle}</span>
        {action ? (
          <button
            type="button"
            onClick={() => navigate(action.key)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--primary)] px-3.5 text-sm font-semibold text-[var(--primary-text)] cursor-pointer"
          >
            {action.label}
          </button>
        ) : (
          <span className="w-10" />
        )}
      </div>

      <div className="mx-auto grid max-w-[1600px] lg:grid-cols-[248px_minmax(0,1fr)]">
        {/* Sidebar Navigation */}
        <aside
          id="main-sidebar-nav"
          className={`${
            mobileOpen ? 'block' : 'hidden'
          } lg:block border-b lg:border-b-0 lg:border-r border-[var(--border)] bg-[var(--bg-surface)] lg:sticky lg:top-16 lg:h-[calc(100vh-4rem)] lg:overflow-y-auto p-3`}
        >
          <nav aria-label="Main navigation" className="space-y-1">
            {primaryNav.map((item) => {
              const Icon = item.icon;
              const isActive = active === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => navigate(item.key)}
                  className={`flex w-full min-h-[44px] items-center justify-between gap-2.5 rounded-xl px-3.5 py-2 text-left text-[15px] font-semibold transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[var(--bg-active)] text-[var(--primary-soft-text)] border border-[var(--primary)]/30'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    {Icon && <Icon size={18} className="shrink-0" aria-hidden="true" />}
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.shortcut && (
                    <kbd className="hidden xl:inline-flex rounded-md border border-[var(--border)] bg-[var(--bg-app)] px-1.5 py-0.5 text-[11px] font-bold text-[var(--text-muted)]">
                      {item.shortcut}
                    </kbd>
                  )}
                </button>
              );
            })}
          </nav>

          {moreNav.length > 0 && (
            <div className="mt-4 border-t border-[var(--border)] pt-3">
              <button
                type="button"
                aria-expanded={moreOpen}
                onClick={() => setMoreOpen((v) => !v)}
                className="flex w-full min-h-[42px] items-center justify-between rounded-xl px-3.5 py-2 text-sm font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <Settings size={17} aria-hidden="true" />
                  <span>More / Settings</span>
                </span>
                {moreOpen ? (
                  <ChevronDown size={16} aria-hidden="true" />
                ) : (
                  <ChevronRight size={16} aria-hidden="true" />
                )}
              </button>

              {moreOpen && (
                <div className="mt-1 space-y-0.5 pl-2">
                  {moreNav.map((item) => {
                    const Icon = item.icon;
                    const isActive = active === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        aria-current={isActive ? 'page' : undefined}
                        onClick={() => navigate(item.key)}
                        className={`flex w-full min-h-[40px] items-center gap-2.5 rounded-xl px-3 py-1.5 text-left text-sm font-medium transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-[var(--bg-active)] text-[var(--primary-soft-text)] font-semibold'
                            : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {Icon && <Icon size={16} className="shrink-0" aria-hidden="true" />}
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </aside>

        {/* Main Content Area */}
        <div className="min-w-0 p-4 sm:p-6 lg:p-7">
          <div className="space-y-6">{children}</div>
        </div>
      </div>
    </div>
  );
}
