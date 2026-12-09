import React from 'react';

/**
 * Standard surface card.
 */
export function Card({ children, className = '', padding = 'p-5', ...props }) {
  return (
    <div
      className={`rounded-2xl border border-[var(--border)] bg-[var(--bg-surface)] shadow-[var(--shadow-sm)] ${padding} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

/**
 * Clickable KPI / summary card for Home screen.
 */
export function SummaryCard({
  label,
  value,
  detail,
  icon: Icon,
  tone = 'neutral',
  onClick,
  className = '',
}) {
  const toneRing = {
    ok: 'hover:border-[var(--success)]',
    warning: 'border-[var(--warning)]/40 hover:border-[var(--warning)]',
    danger: 'border-[var(--danger)]/40 hover:border-[var(--danger)]',
    teal: 'hover:border-[var(--primary)]',
    neutral: 'hover:border-[var(--primary)]',
  }[tone] || 'hover:border-[var(--primary)]';

  const iconBg = {
    ok: 'bg-[var(--success-soft)] text-[var(--success-text)]',
    warning: 'bg-[var(--warning-soft)] text-[var(--warning-text)]',
    danger: 'bg-[var(--danger-soft)] text-[var(--danger-text)]',
    teal: 'bg-[var(--primary-soft)] text-[var(--primary-soft-text)]',
    neutral: 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]',
  }[tone] || 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]';

  return (
    <button
      type="button"
      onClick={onClick}
      className={`group flex w-full flex-col justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--bg-surface)] p-4 text-left shadow-[var(--shadow-sm)] transition-all cursor-pointer hover:shadow-[var(--shadow-md)] ${toneRing} ${className}`}
    >
      <div className="flex w-full items-center justify-between gap-2">
        <span className="text-sm font-semibold text-[var(--text-secondary)]">{label}</span>
        {Icon && (
          <span className={`inline-flex h-8 w-8 items-center justify-center rounded-lg ${iconBg}`}>
            <Icon size={17} aria-hidden="true" />
          </span>
        )}
      </div>
      <div>
        <strong className="block text-2xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums">
          {value}
        </strong>
        {detail && (
          <span className="mt-1 block text-xs font-medium text-[var(--text-muted)] group-hover:text-[var(--primary)]">
            {detail} →
          </span>
        )}
      </div>
    </button>
  );
}
