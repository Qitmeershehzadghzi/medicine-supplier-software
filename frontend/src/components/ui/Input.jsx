import React, { useId } from 'react';

/**
 * Accessible labeled text/number/date input with helper & error support.
 */
export const Input = React.forwardRef(function Input(
  {
    label,
    hint,
    error,
    icon: Icon,
    rightElement,
    id,
    className = '',
    containerClassName = '',
    ...props
  },
  ref
) {
  const autoId = useId();
  const inputId = id || autoId;

  return (
    <div className={`min-w-0 space-y-1.5 ${containerClassName}`}>
      {label && (
        <label
          htmlFor={inputId}
          className="block text-sm font-semibold text-[var(--text-primary)]"
        >
          {label}
        </label>
      )}
      <div
        className={`flex items-center gap-2 rounded-xl border bg-[var(--bg-surface)] px-3 min-h-[44px] transition-colors focus-within:border-[var(--primary)] focus-within:ring-2 focus-within:ring-[var(--primary)]/20 ${
          error ? 'border-[var(--danger)]' : 'border-[var(--border-strong)]'
        }`}
      >
        {Icon && <Icon size={18} className="shrink-0 text-[var(--text-muted)]" aria-hidden="true" />}
        <input
          ref={ref}
          id={inputId}
          className={`w-full min-w-0 bg-transparent py-2 text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none ${className}`}
          aria-invalid={error ? 'true' : undefined}
          {...props}
        />
        {rightElement}
      </div>
      {error && (
        <p role="alert" className="text-xs font-medium text-[var(--danger)]">
          {error}
        </p>
      )}
      {!error && hint && (
        <p className="text-xs text-[var(--text-muted)]">{hint}</p>
      )}
    </div>
  );
});
