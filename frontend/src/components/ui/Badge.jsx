import React from 'react';

const TONES = {
  ok: 'bg-[var(--success-soft)] text-[var(--success-text)] border-[var(--success)]/25',
  warning: 'bg-[var(--warning-soft)] text-[var(--warning-text)] border-[var(--warning)]/25',
  danger: 'bg-[var(--danger-soft)] text-[var(--danger-text)] border-[var(--danger)]/25',
  teal: 'bg-[var(--primary-soft)] text-[var(--primary-soft-text)] border-[var(--primary)]/25',
  neutral: 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] border-[var(--border)]',
};

/**
 * Semantic status pill: green OK, amber expiring/warning, red expired/overdue.
 */
export function Badge({ tone = 'neutral', children, className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold leading-5 whitespace-nowrap ${TONES[tone] || TONES.neutral} ${className}`}
    >
      {children}
    </span>
  );
}
