import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ChevronDown, Search, X } from 'lucide-react';
import { Avatar } from './Avatar';

/**
 * Keyboard-friendly searchable dropdown with recent items prioritized at the top.
 *
 * items: [{ id, label, sublabel, rightText, rightSubtext, avatarName, avatarSrc, searchText }]
 */
export const SearchSelect = React.forwardRef(function SearchSelect(
  {
    label,
    items = [],
    value = '',
    onChange,
    recentIds = [],
    placeholder = 'Type to search…',
    emptyMessage = 'No matching items found.',
    clearOnSelect = false,
    showAvatar = true,
    disabled = false,
    className = '',
    onKeyDownExternal,
  },
  forwardedRef
) {
  const id = useId();
  const listId = `${id}-listbox`;
  const containerRef = useRef(null);
  const inputRef = useRef(null);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  // Sync ref
  useEffect(() => {
    if (!forwardedRef) return;
    if (typeof forwardedRef === 'function') forwardedRef(inputRef.current);
    else forwardedRef.current = inputRef.current;
  }, [forwardedRef]);

  const selectedItem = useMemo(
    () => items.find((item) => item.id === value) || null,
    [items, value]
  );

  // Sort with recentIds first, then filter by query
  const filteredItems = useMemo(() => {
    const recentOrder = new Map(recentIds.map((rid, idx) => [rid, idx]));
    const q = query.trim().toLowerCase();

    const matched = q
      ? items.filter((item) => {
          const hay = `${item.label} ${item.sublabel || ''} ${item.searchText || ''}`.toLowerCase();
          return hay.includes(q);
        })
      : items;

    return [...matched]
      .sort((a, b) => {
        const ra = recentOrder.has(a.id) ? recentOrder.get(a.id) : 9999;
        const rb = recentOrder.has(b.id) ? recentOrder.get(b.id) : 9999;
        return ra - rb;
      })
      .slice(0, 40);
  }, [items, recentIds, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, open]);

  // Close when clicking outside
  useEffect(() => {
    const onDocClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const selectItem = (item) => {
    onChange(item.id, item);
    setOpen(false);
    setQuery(clearOnSelect ? '' : '');
  };

  const handleKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) setOpen(true);
      else setActiveIndex((prev) => Math.min(prev + 1, Math.max(0, filteredItems.length - 1)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => Math.max(prev - 1, 0));
    } else if (e.key === 'Enter') {
      if (open && filteredItems.length > 0) {
        e.preventDefault();
        selectItem(filteredItems[activeIndex] || filteredItems[0]);
      } else if (!open && query.trim() && filteredItems.length > 0) {
        e.preventDefault();
        selectItem(filteredItems[0]);
      }
    } else if (e.key === 'Escape') {
      if (open) {
        e.stopPropagation();
        setOpen(false);
      }
    }
    onKeyDownExternal?.(e);
  };

  const displayValue = open ? query : selectedItem ? selectedItem.label : query;
  const recentSet = useMemo(() => new Set(recentIds), [recentIds]);

  return (
    <div ref={containerRef} className={`relative space-y-1.5 ${className}`}>
      {label && (
        <label htmlFor={id} className="block text-sm font-semibold text-[var(--text-primary)]">
          {label}
        </label>
      )}
      <div className="relative flex items-center rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] min-h-[44px] px-3 gap-2 focus-within:border-[var(--primary)] focus-within:ring-2 focus-within:ring-[var(--primary)]/20">
        {!open && selectedItem && showAvatar ? (
          <Avatar name={selectedItem.avatarName || selectedItem.label} src={selectedItem.avatarSrc} size="sm" />
        ) : (
          <Search size={18} className="shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
        )}
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          aria-autocomplete="list"
          aria-activedescendant={open && filteredItems[activeIndex] ? listId + '-' + activeIndex : undefined}
          disabled={disabled}
          value={displayValue}
          placeholder={placeholder}
          onFocus={() => {
            setOpen(true);
            setQuery('');
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!open) setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          className="w-full min-w-0 bg-transparent py-2 text-base font-medium text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
        />
        {(query || (selectedItem && clearOnSelect)) ? (
          <button
            type="button"
            tabIndex={-1}
            aria-label="Clear search"
            onClick={() => {
              setQuery('');
              inputRef.current?.focus();
            }}
            className="rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            <X size={15} aria-hidden="true" />
          </button>
        ) : (
          <ChevronDown size={16} className="shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
        )}
      </div>

      {open && (
        <div
          id={listId}
          role="listbox"
          className="absolute left-0 right-0 top-full z-40 mt-1.5 max-h-72 overflow-y-auto rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-[var(--shadow-lg)] divide-y divide-[var(--border)]"
        >
          {filteredItems.length === 0 ? (
            <div className="px-4 py-6 text-center text-sm text-[var(--text-muted)]">
              {emptyMessage}
            </div>
          ) : (
            filteredItems.map((item, idx) => {
              const isActive = idx === activeIndex;
              const isRecent = recentSet.has(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  id={listId + '-' + idx}
                  tabIndex={-1}
                  aria-selected={item.id === value}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onMouseDown={event => event.preventDefault()}
                  onClick={() => selectItem(item)}
                  className={`flex w-full min-h-[44px] items-center justify-between gap-2 px-3 py-2.5 text-left transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                      : 'hover:bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {showAvatar && (
                      <Avatar name={item.avatarName || item.label} src={item.avatarSrc} size="sm" />
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-semibold">{item.label}</span>
                        {isRecent && (
                          <span className="hidden sm:inline rounded bg-[var(--primary-soft)] px-1.5 py-0.2 text-[10px] font-bold uppercase text-[var(--primary-soft-text)]">
                            Recent
                          </span>
                        )}
                      </div>
                      {item.sublabel && (
                        <p className="truncate text-xs text-[var(--text-muted)]">{item.sublabel}</p>
                      )}
                    </div>
                  </div>
                  {(item.rightText || item.rightSubtext) && (
                    <div className="shrink-0 text-right">
                      {item.rightText && (
                        <span className="block text-sm font-semibold text-[var(--primary)] tabular-nums">
                          {item.rightText}
                        </span>
                      )}
                      {item.rightSubtext && (
                        <span className="block text-xs text-[var(--text-muted)] tabular-nums">
                          {item.rightSubtext}
                        </span>
                      )}
                    </div>
                  )}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
});
