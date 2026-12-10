import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  HelpCircle,
  LayoutGrid,
  Menu,
  Search,
  Settings,
  X,
} from 'lucide-react';

/**
 * Application shell: grouped, collapsible navigation (few top-level modules,
 * sub-items inside) plus a quick filter. Also accepts a flat `primaryNav`
 * list so staff workspaces keep working unchanged.
 */
export default function WorkspaceLayout({
  navGroups = [],
  primaryNav = [],
  moreNav = [],
  homeItem = null,
  active,
  onSelect,
  title,
  action,
  children,
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [query, setQuery] = useState('');

  const groups = useMemo(() => {
    if (navGroups.length) return navGroups;
    const built = [];
    if (primaryNav.length) {
      built.push({ key: 'main', label: 'Workspace', icon: LayoutGrid, items: primaryNav });
    }
    if (moreNav.length) {
      built.push({ key: 'more', label: 'More / Settings', icon: Settings, items: moreNav });
    }
    return built;
  }, [navGroups, primaryNav, moreNav]);

  const activeGroupKey = useMemo(() => {
    const group = groups.find((g) => g.items.some((item) => item.key === active));
    return group?.key || groups[0]?.key;
  }, [groups, active]);

  const [openGroups, setOpenGroups] = useState(() =>
    activeGroupKey ? { [activeGroupKey]: true } : {}
  );

  useEffect(() => {
    if (!activeGroupKey) return;
    setOpenGroups((prev) => (prev[activeGroupKey] ? prev : { ...prev, [activeGroupKey]: true }));
  }, [activeGroupKey]);

  const allItems = useMemo(
    () => groups.flatMap((group) => group.items.map((item) => ({ ...item, groupKey: group.key }))),
    [groups]
  );
  const current = allItems.find((item) => item.key === active);
  const pageTitle = title || current?.label || 'PharmaDistro';
  const isHome = homeItem?.key === active;

  const normalizedQuery = query.trim().toLowerCase();
  const matches = normalizedQuery
    ? allItems.filter((item) => item.label.toLowerCase().includes(normalizedQuery))
    : [];

  function navigate(key) {
    onSelect(key);
    setMobileOpen(false);
    window.scrollTo({ top: 0 });
  }

  function toggleGroup(key) {
    setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  const renderItem = (item, nested) => {
    const Icon = item.icon;
    const isActive = active === item.key;
    return (
      <button
        key={item.key}
        type="button"
        aria-current={isActive ? 'page' : undefined}
        onClick={() => navigate(item.key)}
        className={`group flex w-full items-center justify-between gap-2 rounded-lg text-left transition-colors cursor-pointer ${
          nested ? 'min-h-[40px] px-3 py-1.5 text-sm' : 'min-h-[44px] px-3.5 py-2 text-[15px]'
        } ${
          isActive
            ? 'bg-[var(--bg-active)] font-semibold text-[var(--primary-soft-text)] shadow-[inset_2px_0_0_var(--primary)]'
            : 'font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
        }`}
      >
        <span className="flex min-w-0 items-center gap-2.5">
          {Icon && (
            <Icon
              size={nested ? 16 : 18}
              className={`shrink-0 ${isActive ? 'text-[var(--primary)]' : 'text-[var(--text-muted)] group-hover:text-[var(--text-secondary)]'}`}
              aria-hidden="true"
            />
          )}
          <span className="truncate">{item.label}</span>
        </span>
        {item.shortcut && (
          <kbd className="hidden shrink-0 rounded border border-[var(--border)] bg-[var(--bg-app)] px-1.5 py-0.5 text-[11px] font-bold text-[var(--text-muted)] xl:inline-flex">
            {item.shortcut}
          </kbd>
        )}
      </button>
    );
  };

  const navigation = (
    <div className="flex h-full flex-col">
      <div className="px-3 pb-3 pt-4">
        <label className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg-app)] px-2.5 py-2 focus-within:border-[var(--primary)]">
          <Search size={15} className="shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Find a screen…"
            aria-label="Find a screen"
            className="w-full min-w-0 border-0 bg-transparent p-0 text-sm text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="cursor-pointer text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <X size={14} />
            </button>
          )}
        </label>
      </div>

      <nav aria-label="Main navigation" className="flex-1 space-y-1 overflow-y-auto px-2 pb-4">
        {normalizedQuery ? (
          <>
            <p className="px-2 pb-1 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              {matches.length} result{matches.length === 1 ? '' : 's'}
            </p>
            {matches.map((item) => renderItem(item, false))}
            {matches.length === 0 && (
              <p className="px-2 py-6 text-center text-sm text-[var(--text-muted)]">
                No screen matches “{query}”.
              </p>
            )}
          </>
        ) : (
          <>
            {homeItem && renderItem(homeItem, false)}
            {homeItem && <div className="my-1 h-px bg-[var(--border)]" />}
          </>
        )}
        {!normalizedQuery &&
          groups.map((group) => {
            const GroupIcon = group.icon;
            const isOpen = !!openGroups[group.key];
            const hasActive = group.items.some((item) => item.key === active);
            return (
              <div key={group.key}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => toggleGroup(group.key)}
                  className={`flex w-full min-h-[42px] items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-[13px] font-bold uppercase tracking-wide transition-colors cursor-pointer ${
                    hasActive
                      ? 'text-[var(--primary-soft-text)]'
                      : 'text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-secondary)]'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    {GroupIcon && (
                      <GroupIcon size={16} className="shrink-0" aria-hidden="true" />
                    )}
                    <span className="truncate">{group.label}</span>
                  </span>
                  <ChevronDown
                    size={15}
                    aria-hidden="true"
                    className={`shrink-0 transition-transform ${isOpen ? '' : '-rotate-90'}`}
                  />
                </button>
                {isOpen && (
                  <div className="mt-0.5 space-y-0.5 border-l border-[var(--border)] pl-1.5 ml-3.5">
                    {group.items.map((item) => renderItem(item, true))}
                  </div>
                )}
              </div>
            );
          })}
      </nav>

      <div className="border-t border-[var(--border)] px-3 py-3">
        <p className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
          <HelpCircle size={14} aria-hidden="true" />
          Press <kbd className="rounded border border-[var(--border)] bg-[var(--bg-app)] px-1 font-bold">?</kbd> for shortcuts
        </p>
      </div>
    </div>
  );

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[var(--bg-app)] text-[var(--text-primary)]">
      {/* Mobile / tablet top bar */}
      <div className={`${isHome ? 'hidden' : 'flex'} items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--bg-surface)] px-4 py-2.5 lg:hidden`}>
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
        <span className="truncate text-sm font-bold text-[var(--text-primary)]">{pageTitle}</span>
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

      <div className={isHome ? 'mx-auto max-w-[1120px]' : 'mx-auto grid max-w-[1600px] lg:grid-cols-[256px_minmax(0,1fr)]'}>
        {!isHome && <aside
          id="main-sidebar-nav"
          className={`${
            mobileOpen ? 'block' : 'hidden'
          } max-h-[calc(100vh-7rem)] overflow-y-auto border-b border-[var(--border)] bg-[var(--bg-surface)] p-0 lg:sticky lg:top-16 lg:block lg:h-[calc(100vh-4rem)] lg:max-h-none lg:overflow-visible lg:border-b-0 lg:border-r`}
        >
          {navigation}
        </aside>}

        <div className="min-w-0 p-4 sm:p-6 lg:p-7">
          <div className="space-y-6">{children}</div>
        </div>
      </div>
    </div>
  );
}
