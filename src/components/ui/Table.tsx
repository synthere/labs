'use client';

import {
  type HTMLAttributes,
  type TableHTMLAttributes,
  type ThHTMLAttributes,
} from 'react';

export function Table({ className = '', ...props }: TableHTMLAttributes<HTMLTableElement>) {
  return (
    <div className="max-w-full overflow-x-auto">
      <table
        className={['w-full min-w-full text-left text-sm text-nb-text', className].filter(Boolean).join(' ')}
        {...props}
      />
    </div>
  );
}

export function THead({ className = '', ...props }: HTMLAttributes<HTMLTableSectionElement>) {
  return (
    <thead
      className={[
        'sticky top-0 z-10 border-b border-nb-border-subtle bg-nb-bg',
        'text-[11px] uppercase tracking-[0.08em] text-nb-text-muted',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...props}
    />
  );
}

export function TBody({ className = '', ...props }: HTMLAttributes<HTMLTableSectionElement>) {
  return (
    <tbody
      className={['divide-y divide-nb-border-subtle border-b border-nb-border-subtle', className]
        .filter(Boolean)
        .join(' ')}
      {...props}
    />
  );
}

export function TH({ className = '', scope = 'col', ...props }: ThHTMLAttributes<HTMLTableCellElement>) {
  return (
    <th
      scope={scope}
      className={['px-4 py-3 font-medium whitespace-nowrap', className].filter(Boolean).join(' ')}
      {...props}
    />
  );
}

export function TD({ className = '', ...props }: HTMLAttributes<HTMLTableCellElement>) {
  return <td className={['px-4 py-3 align-middle', className].filter(Boolean).join(' ')} {...props} />;
}
