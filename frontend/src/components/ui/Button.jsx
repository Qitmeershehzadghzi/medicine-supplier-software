import React from 'react';

const VARIANTS = {
  primary:
    'bg-[var(--primary)] text-[var(--primary-text)] hover:bg-[var(--primary-hover)] border border-transparent shadow-sm',
  secondary:
    'bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] border border-[var(--border-strong)] shadow-sm',
  ghost:
    'bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] border border-transparent',
  danger:
    'bg-[var(--btn-danger)] text-white hover:bg-[var(--btn-danger-hover)] border border-transparent shadow-sm',
  success:
    'bg-[var(--btn-success)] text-white hover:bg-[var(--btn-success-hover)] border border-transparent shadow-sm',
};

const SIZES = {
  sm: 'min-h-[38px] px-3 py-1.5 text-sm',
  md: 'min-h-[44px] px-4 py-2 text-[15px]',
  lg: 'min-h-[52px] px-5 py-3 text-base',
};

/**
 * Shared Button with optional keyboard shortcut hint pill.
 */
export const Button = React.forwardRef(function Button(
  {
    variant = 'primary',
    size = 'md',
    shortcut,
    icon: Icon,
    children,
    className = '',
    type = 'button',
    disabled = false,
    ...props
  },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${VARIANTS[variant] || VARIANTS.primary} ${SIZES[size] || SIZES.md} ${className}`}
      {...props}
    >
      {Icon && <Icon size={18} aria-hidden="true" className="shrink-0" />}
      <span>{children}</span>
      {shortcut && (
        <kbd
          className="ml-1 hidden sm:inline-flex items-center rounded-md px-1.5 py-0.5 text-xs font-bold tracking-tight opacity-85 border border-current/25 bg-black/10 dark:bg-white/10"
          aria-hidden="true"
        >
          {shortcut}
        </kbd>
      )}
    </button>
  );
});
