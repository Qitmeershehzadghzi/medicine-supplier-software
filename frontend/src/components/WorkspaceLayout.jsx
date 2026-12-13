import { useDeskKeys } from './useDeskKeys';
import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, LayoutGrid, Menu, Search, Settings, X } from 'lucide-react';

function Navigation({ groups, homeItem, active, onSelect }) {
  const [query, setQuery] = useState('');
  const activeGroup = groups.find(group => group.items.some(item => item.key === active))?.key;
  const [openGroup, setOpenGroup] = useState(desktop ? null : activeGroup);
  const search = query.trim().toLowerCase();
  const results = search
    ? [homeItem, ...groups.flatMap(group => group.items)].filter(item => item?.label.toLowerCase().includes(search))
    : [];

  const bar = useRef(null);
  const timer = useRef();
  const hovered = useRef(null);
  useEffect(() => {
    setOpenGroup(desktop ? null : activeGroup);
    if (!desktop) return;
    function outside(event) {
      if (!bar.current?.contains(event.target)) {
        setOpenGroup(null);
        setQuery('');
      }
    }
    document.addEventListener('pointerdown', outside);
    return () => {
      clearTimeout(timer.current);
      document.removeEventListener('pointerdown', outside);
    };
  }, [desktop, activeGroup]);

  function handleKeys(event) {
    const { target, key } = event;
    const parent = target.closest('.workspace-nav-children')?.previousElementSibling;
    const trigger = parent || target.closest('.workspace-nav-group');
    clearTimeout(timer.current);
    hovered.current = null;
    if (key === 'Escape' && (openGroup || query)) {
      event.preventDefault();
      event.stopPropagation();
      trigger?.focus();
      setOpenGroup(null);
      setQuery('');
    } else if (target.matches('button') && !search && ['ArrowLeft', 'ArrowRight'].includes(key)) {
      event.preventDefault();
      const buttons = [...bar.current.querySelectorAll('.workspace-nav-items > button, .workspace-nav-group')];
      const index = buttons.indexOf(trigger || target);
      const next = buttons[(index + buttons.length + (key === 'ArrowRight' ? 1 : -1)) % buttons.length];
      next.focus();
      setOpenGroup(openGroup && next.dataset.group || null);
    } else if (trigger && ['ArrowDown', 'ArrowUp'].includes(key)) {
      event.preventDefault();
      setOpenGroup(trigger.dataset.group);
      requestAnimationFrame(() => {
        const links = [...(trigger.nextElementSibling?.querySelectorAll('button') || [])];
        const index = parent ? links.indexOf(target) : (key === 'ArrowDown' ? -1 : 0);
        links[(index + links.length + (key === 'ArrowDown' ? 1 : -1)) % links.length]?.focus();
      });
    }
  }

  const isCurrent = item => (activeItem ? item === activeItem : item?.key === active);

  function renderItem(item, nested = false) {
    const { key, label, icon: Icon, shortcut } = item;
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
    <nav ref={bar} onKeyDown={desktop ? handleKeys : undefined}
      onBlur={event => {
        if (desktop && event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
          setOpenGroup(null);
          setQuery('');
        }
      }} className="workspace-navigation" aria-label="Workspace">
      <form role="search" className="workspace-search" onSubmit={event => {
        event.preventDefault();
        if (results.length) {
          setQuery('');
          onSelect(results[0].key);
        }
      }}>
        <Search size={17} aria-hidden="true" />
        <input type="search" value={query} onChange={event => { if (desktop) setOpenGroup(null); setQuery(event.target.value); }} aria-label="Find a screen" placeholder="Find a screen · Alt+M" />
      </form>
      {search ? (
        <div className="workspace-nav-items screen-results">
          {results.map(item => renderItem(item))}
          {!results.length && <p className="px-2 py-3 text-sm text-[var(--text-secondary)]">No matching screens.</p>}
        </div>
      ) : (
        <div className="workspace-nav-items">
          {homeItem && renderItem(homeItem)}
          {groups.map(({ key, label, icon: Icon, items }) => (
            <div key={key} onPointerEnter={event => {
              if (!desktop || event.pointerType !== 'mouse') return;
              clearTimeout(timer.current);
              hovered.current = key;
              setOpenGroup(key);
            }} onPointerLeave={event => {
              if (!desktop || event.pointerType !== 'mouse') return;
              hovered.current = null;
              const group = event.currentTarget;
              timer.current = setTimeout(() => {
                if (!group.querySelector('.workspace-nav-children :focus')) {
                  setOpenGroup(current => current === key ? null : current);
                }
              }, 150);
            }}>
              <button type="button" className="workspace-nav-link workspace-nav-group" aria-expanded={openGroup === key}
                data-group={key} data-active={activeGroup === key || undefined}
                onClick={event => {
                  setOpenGroup(openGroup === key && !(event.detail && hovered.current === key) ? null : key);
                  hovered.current = null;
                }}>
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

function TopNavigation({ groups, homeItem, active, activeItem, onSelect }) {
  const [openMenu, setOpenMenu] = useState(null);
  const barRef = useRef(null);
  const inlineItems = groups.length === 1 ? groups[0].items : null;

  useEffect(() => {
    if (!openMenu) return undefined;
    const onPointerDown = event => {
      if (barRef.current && !barRef.current.contains(event.target)) setOpenMenu(null);
    };
    const onKeyDown = event => { if (event.key === 'Escape') setOpenMenu(null); };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [openMenu]);

  const isCurrent = item => (activeItem ? item === activeItem : item?.key === active);

  function linkClass(current) {
    return 'workspace-toplink' + (current ? ' workspace-toplink--current' : '');
  }

  return (
    <nav className="workspace-topnav no-print" aria-label="Main menu" ref={barRef}>
      {homeItem && (
        <button type="button" className={linkClass(isCurrent(homeItem))}
          aria-current={isCurrent(homeItem) ? 'page' : undefined} onClick={() => onSelect(homeItem.key)}>
          {homeItem.icon && <homeItem.icon size={17} aria-hidden="true" />}
          <span>{homeItem.label}</span>
        </button>
      )}

      {inlineItems
        ? inlineItems.map(item => (
            <button key={item.key} type="button" className={linkClass(isCurrent(item))}
              aria-current={isCurrent(item) ? 'page' : undefined} onClick={() => onSelect(item.key)}>
              {item.icon && <item.icon size={17} aria-hidden="true" />}
              <span>{item.label}</span>
            </button>
          ))
        : groups.map(({ key, label, icon: Icon, items }) => {
            const groupActive = items.some(isCurrent);
            const open = openMenu === key;
            return (
              <div className="workspace-topgroup" key={key}>
                <button type="button" className={linkClass(groupActive)} aria-haspopup="menu" aria-expanded={open}
                  onClick={() => setOpenMenu(open ? null : key)}>
                  {Icon && <Icon size={17} aria-hidden="true" />}
                  <span>{label}</span>
                  <ChevronDown size={14} aria-hidden="true" className={'workspace-topcaret' + (open ? ' workspace-topcaret--open' : '')} />
                </button>
                {open && (
                  <div className="workspace-topmenu" role="menu" aria-label={label}>
                    {items.map(item => (
                      <button key={item.key} type="button" role="menuitem" className="workspace-topmenu-link"
                        aria-current={isCurrent(item) ? 'page' : undefined}
                        onClick={() => { setOpenMenu(null); onSelect(item.key); }}>
                        {item.icon && <item.icon size={17} aria-hidden="true" />}
                        <span>{item.label}</span>
                        {item.shortcut && <kbd aria-hidden="true">{item.shortcut}</kbd>}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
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
  const activeItem = current || (homeItem?.key === active ? homeItem : undefined);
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
          <Navigation groups={groups} homeItem={homeItem} active={active} activeItem={activeItem} onSelect={navigate} />
        </div>
      </dialog>
    </div>
  );
}
