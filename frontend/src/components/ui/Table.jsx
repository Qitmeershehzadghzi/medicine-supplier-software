import React, { useState } from 'react';
import { Columns3 } from 'lucide-react';

/**
 * Reusable Table with essential columns shown by default and extra columns behind a "Columns" toggle.
 *
 * columns: [{ key, label, align?: 'left'|'right'|'center', optional?: boolean, render: (row, idx) => ReactNode }]
 */
export function Table({
  columns = [],
  rows = [],
  rowKey,
  emptyState,
  emptyMessage = 'No records found.',
  enableColumnToggle = false,
  className = '',
}) {
  const hasOptional = enableColumnToggle && columns.some((c) => c.optional);
  const [showOptional, setShowOptional] = useState(false);

  const visibleColumns = columns.filter((col) => !col.optional || showOptional);

  const alignClass = {
    left: 'text-left',
    right: 'text-right',
    center: 'text-center',
  };

  return (
    <div className={`space-y-2 ${className}`}>
      {hasOptional && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setShowOptional((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            <Columns3 size={14} aria-hidden="true" />
            <span>{showOptional ? 'Fewer columns' : 'All columns'}</span>
          </button>
        </div>
      )}

      {rows.length === 0 ? (
        emptyState || (
          <div className="rounded-xl border border-dashed border-[var(--border-strong)] py-10 px-4 text-center text-sm text-[var(--text-muted)]">
            {emptyMessage}
          </div>
        )
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--bg-surface)]">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-[var(--border)] bg-[var(--bg-subtle)]/70">
                {visibleColumns.map((col) => (
                  <th
                    key={col.key}
                    scope="col"
                    className={`px-3.5 py-2.5 text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] whitespace-nowrap ${alignClass[col.align || 'left']}`}
                  >
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {rows.map((row, idx) => (
                <tr
                  key={rowKey ? rowKey(row, idx) : idx}
                  className="hover:bg-[var(--bg-subtle)]/60 transition-colors"
                >
                  {visibleColumns.map((col) => (
                    <td
                      key={col.key}
                      className={`px-3.5 py-3 text-[var(--text-primary)] ${alignClass[col.align || 'left']}`}
                    >
                      {col.render(row, idx)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
