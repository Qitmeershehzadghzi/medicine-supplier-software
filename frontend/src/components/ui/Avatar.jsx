import React from 'react';

const PALETTE = [
  'bg-teal-600 text-white',
  'bg-emerald-600 text-white',
  'bg-sky-600 text-white',
  'bg-amber-600 text-white',
  'bg-indigo-600 text-white',
  'bg-rose-600 text-white',
  'bg-cyan-700 text-white',
];

function getInitials(name = '') {
  const words = String(name).trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '?';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

function getColorClass(name = '') {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) | 0;
  }
  return PALETTE[Math.abs(hash) % PALETTE.length];
}

const SIZES = {
  sm: 'h-7 w-7 text-xs',
  md: 'h-9 w-9 text-sm',
  lg: 'h-11 w-11 text-base',
};

/**
 * Displays a company/store/user logo if provided, or deterministic colored initials.
 */
export function Avatar({ name = '', src = '', size = 'md', className = '' }) {
  const sizeClass = SIZES[size] || SIZES.md;

  if (src) {
    return (
      <img
        src={src}
        alt={name || 'Logo'}
        className={`${sizeClass} shrink-0 rounded-lg object-contain bg-white border border-[var(--border)] ${className}`}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`${sizeClass} ${getColorClass(name)} inline-flex shrink-0 items-center justify-center rounded-lg font-bold tracking-tight select-none ${className}`}
    >
      {getInitials(name)}
    </span>
  );
}
