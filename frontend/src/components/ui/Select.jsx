import React, { useId } from 'react';

/**
 * Accessible labeled select dropdown.
 */
export const Select = React.forwardRef(function Select(
  {
    label,
    hint,
    error,
    id,
    children,
    className = '',
    containerClassName = '',
    ...props
  },
  ref
) {
  const autoId = useId();
  const selectId = id || autoId;

  return (
    <div className={`min-w-0 space-y-1.5 ${containerClassName}`}>
      {label && (
        <label
          htmlFor={selectId}
          className="block text-sm font-semibold text-[var(--text-primary)]"
        >
          {label}
        </label>
      )}
      <select
        ref={ref}
        id={selectId}
        className={`w-full min-w-0 min-h-[44px] rounded-xl border bg-[var(--bg-surface)] px-3 py-2 text-base text-[var(--text-primary)] focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/20 ${
          error ? 'border-[var(--danger)]' : 'border-[var(--border-strong)]'
        } ${className}`}
        aria-invalid={error ? 'true' : undefined}
        {...props}
      >
        {children}
      </select>
      {error && (
        <p role="alert" className="text-xs font-medium text-[var(--danger)]">
          {error}
        </p>
      )}
      {!error && hint && <p className="text-xs text-[var(--text-muted)]">{hint}</p>}
    </div>
  );
});
