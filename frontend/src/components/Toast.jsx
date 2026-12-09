import React, { useEffect } from 'react';
import { CheckCircle2, XCircle, Info, X } from 'lucide-react';

/**
 * Lightweight toast notification system (no external deps).
 *
 * Usage:
 *   const [toast, setToast] = useState(null);
 *   setToast({ type: 'success' | 'error' | 'info', message: '...' });
 *   <Toast toast={toast} onClose={() => setToast(null)} />
 */
export default function Toast({ toast, onClose }) {
  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => onClose(), 4500);
    return () => clearTimeout(timer);
  }, [toast, onClose]);

  if (!toast) return null;

  const styles = {
    success: 'bg-[var(--success-soft)] border-[var(--success)]/40 text-[var(--success-text)]',
    error: 'bg-[var(--danger-soft)] border-[var(--danger)]/40 text-[var(--danger-text)]',
    info: 'bg-[var(--primary-soft)] border-[var(--primary)]/40 text-[var(--primary)]'
  };

  const icons = {
    success: <CheckCircle2 className="w-4 h-4 flex-shrink-0" />,
    error: <XCircle className="w-4 h-4 flex-shrink-0" />,
    info: <Info className="w-4 h-4 flex-shrink-0" />
  };

  return (
    <div className="fixed top-5 right-5 z-[100] max-w-sm animate-[fadeIn_0.2s_ease-out]">
      <div className={`flex items-start gap-2.5 p-4 rounded-xl border backdrop-blur-md shadow-[var(--shadow-lg)] text-xs font-semibold ${styles[toast.type] || styles.info}`}>
        {icons[toast.type] || icons.info}
        <span className="flex-1 leading-relaxed">{toast.message}</span>
        <button onClick={onClose} className="opacity-60 hover:opacity-100 transition" aria-label="Close">
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
