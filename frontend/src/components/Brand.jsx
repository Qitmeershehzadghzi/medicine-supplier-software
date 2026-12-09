import React from 'react';
import { defaultLogo, useBusinessProfile } from '../context/BusinessProfile';

/**
 * Logo lockup used across the shell, login screen and print headers.
 * Falls back to the PharmaDistro mark when no business logo is uploaded.
 */
export function Brand({ size = 'md', showTagline = true, name, className = '' }) {
  const context = useBusinessProfile();
  const profile = context?.profile;
  const businessName = name || profile?.name || 'PharmaDistro';
  const customLogo = profile?.logo && profile.logo !== defaultLogo ? profile.logo : null;

  const markSize = { sm: 'h-8 w-8', md: 'h-10 w-10', lg: 'h-14 w-14' }[size] || 'h-10 w-10';

  return (
    <div className={`flex min-w-0 items-center gap-2.5 ${className}`}>
      {customLogo ? (
        <img
          src={customLogo}
          alt=""
          className={`${markSize} shrink-0 rounded-xl border border-[var(--border)] bg-white object-contain p-0.5`}
        />
      ) : (
        <img src="/pharmadistro.svg" alt="" className={`${markSize} shrink-0 rounded-xl`} />
      )}
      <div className="min-w-0">
        <strong className="block truncate text-[15px] font-extrabold leading-tight tracking-tight text-[var(--text-primary)]">
          {businessName}
        </strong>
        {showTagline && (
          <span className="hidden text-[11px] font-medium uppercase tracking-wide text-[var(--text-muted)] sm:block">
            Pharma distribution suite
          </span>
        )}
      </div>
    </div>
  );
}

export default Brand;
