import { useDeskKeys } from './useDeskKeys';
import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, LayoutGrid, Menu, Search, Settings, X } from 'lucide-react';

function Navigation({ groups, homeItem, active, onSelect }) {
  const [query, setQuery] = useState('');
  const activeGroup = groups.find(group => group.items.some(item => item.key === active))?.key;
  const [openGroup, setOpenGroup] = useState(activeGroup);
  const search = query.trim().toLowerCase();
  const results = search
    ? [homeItem, ...groups.flatMap(group => group.items)].filter(item => item?.label.toLowerCase().includes(search))
    : [];

  useEffect(() => { setOpenGroup(activeGroup); }, [activeGroup]);

  function renderItem({ key, label, icon: Icon, shortcut }, nested = false) {
    return (
      <button key={key} type="button" className={'workspace-nav-link' + (nested ? ' workspace-nav-link--nested' : '')}
        aria-current={active === key ? 'page' : undefined} onClick={() => { setQuery(''); onSelect(key); }}>
        {Icon && <Icon size={nested ? 17 : 19} aria-hidden="true" />}
        <span>{label}</span>
        {shortcut && <kbd aria-hidden="true">{shortcut}</kbd>}
      </button>
    );
  }

  return (
    <nav className="workspace-navigation" aria-label="Workspace">
      <form role="search" className="workspace-search" onSubmit={event => {
        event.preventDefault();
        if (results.length) {
          setQuery('');
          onSelect(results[0].key);
        }
      }}>
        <Search size={17} aria-hidden="true" />
        <input type="search" value={query} onChange={event => setQuery(event.target.value)} aria-label="Find a screen" placeholder="Find a screen · Alt+M" />
      </form>
      {search ? (
        <div className="workspace-nav-items">
          {results.map(item => renderItem(item))}
          {!results.length && <p className="px-2 py-3 text-sm text-[var(--text-secondary)]">No matching screens.</p>}
        </div>
      ) : (
        <div className="workspace-nav-items">
          {homeItem && renderItem(homeItem)}
          {groups.map(({ key, label, icon: Icon, items }) => (
            <div key={key}>
              <button type="button" className="workspace-nav-link workspace-nav-group" aria-expanded={openGroup === key}
                data-active={activeGroup === key || undefined} onClick={() => setOpenGroup(openGroup === key ? null : key)}>
                {Icon && <Icon size={19} aria-hidden="true" />}
                <span>{label}</span>
                <ChevronDown size={16} aria-hidden="true" />
              </button>
              {openGroup === key && <div className="workspace-nav-children">{items.map(item => renderItem(item, true))}</div>}
            </div>
          ))}
        </div>
      )}
    </nav>
  );
}

export default function WorkspaceLayout({ navGroups = [], primaryNav = [], moreNav = [], homeItem, active, onSelect, title, action, children }) {
  const menuRef = useRef(null);
  useDeskKeys(menuRef);
  const menuTitle = useId();
  const groups = navGroups.length ? navGroups : [
    ...(primaryNav.length ? [{ key: 'main', label: 'Workspace', icon: LayoutGrid, items: primaryNav }] : []),
    ...(moreNav.length ? [{ key: 'more', label: 'Settings', icon: Settings, items: moreNav }] : [])
  ];
  const allItems = groups.flatMap(group => group.items);
  const currentGroup = groups.find(group => group.items.some(item => item.key === active));
  const current = allItems.find(item => item.key === active);
  const isHome = homeItem?.key === active;
  const pageTitle = title || current?.label || homeItem?.label || 'Workspace';
  const stockShortcut = allItems.find(item => item.key === 'inventory') || allItems.find(item => item.key === 'purchases');
  const billingShortcut = allItems.find(item => item.key === 'billing') || allItems.find(item => item.key === 'sales');
  const quickItems = homeItem ? [homeItem, billingShortcut, stockShortcut].filter(Boolean) : primaryNav.slice(0, 3);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 1024px)');
    const closeOnDesktop = () => { if (desktop.matches) menuRef.current?.close(); };
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, []);

  function navigate(key) {
    menuRef.current?.close();
    onSelect(key);
    window.scrollTo({ top: 0 });
  }

  return (
    <div className="workspace-shell">
      <aside className="workspace-sidebar">
        <Navigation groups={groups} homeItem={homeItem} active={active} onSelect={navigate} />
      </aside>
      <div className="workspace-page">
        {!isHome && (
          <div className="workspace-crumb">
            {homeItem && <button type="button" onClick={() => navigate(homeItem.key)}>Home</button>}
            {homeItem && <ChevronRight size={14} aria-hidden="true" />}
            {currentGroup && <span className="workspace-crumb-group">{currentGroup.label}</span>}
            {currentGroup && <ChevronRight className="workspace-crumb-group" size={14} aria-hidden="true" />}
            <span aria-current="page">{pageTitle}</span>
            {action && <button type="button" className="workspace-crumb-action" onClick={() => navigate(action.key)}>{action.label}</button>}
          </div>
        )}
        <div className="min-w-0 space-y-5">{children}</div>
      </div>

      <nav className="workspace-bottom no-print" aria-label="Quick navigation">
        {quickItems.map(({ key, label, icon: Icon }) => (
          <button type="button" key={key} aria-current={active === key ? 'page' : undefined} onClick={() => navigate(key)}>
            <Icon size={21} aria-hidden="true" />
            <span>{key === 'inventory' ? 'Stock' : label}</span>
          </button>
        ))}
        <button type="button" aria-haspopup="dialog" onClick={() => menuRef.current?.showModal()}>
          <Menu size={22} aria-hidden="true" />
          <span>Menu</span>
        </button>
      </nav>

      <dialog className="workspace-drawer" ref={menuRef} aria-labelledby={menuTitle}
        onClick={event => { if (event.target === event.currentTarget) menuRef.current.close(); }}>
        <div className="workspace-drawer-panel">
          <div className="workspace-drawer-heading">
            <h2 id={menuTitle}>All tools</h2>
            <button type="button" aria-label="Close menu" onClick={() => menuRef.current.close()}><X size={22} aria-hidden="true" /></button>
          </div>
          <Navigation groups={groups} homeItem={homeItem} active={active} onSelect={navigate} />
        </div>
      </dialog>
    </div>
  );
}
