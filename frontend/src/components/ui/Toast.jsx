import React, { useEffect } from 'react';
import { CheckCircle2, Info, X, XCircle } from 'lucide-react';

/**
 * Theme-aware Toast notification.
 */
export function Toast({ toast, onClose }) {
  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => onClose(), 4200);
    return () => clearTimeout(timer);
  }, [toast, onClose]);

  if (!toast) return null;

  const styles = {
    success: 'border-[var(--success)]/40 bg-[var(--success-soft)] text-[var(--success-text)]',
    error: 'border-[var(--danger)]/40 bg-[var(--danger-soft)] text-[var(--danger-text)]',
    info: 'border-[var(--primary)]/40 bg-[var(--primary-soft)] text-[var(--primary-soft-text)]',
  };

  const Icon = {
    success: CheckCircle2,
    error: XCircle,
    info: Info,
  }[toast.type] || Info;

  return (
    <div className="fixed bottom-5 right-5 z-[100] max-w-sm" role="status" aria-live="polite">
      <div
        className={`flex items-start gap-3 rounded-xl border px-4 py-3.5 shadow-[var(--shadow-lg)] text-sm font-semibold ${
          styles[toast.type] || styles.info
        }`}
      >
        <Icon size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
        <span className="flex-1 leading-snug">{toast.message}</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Dismiss notification"
          className="rounded p-0.5 opacity-70 hover:opacity-100 cursor-pointer"
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
