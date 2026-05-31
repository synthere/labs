'use client';

import { forwardRef, type SelectHTMLAttributes } from 'react';

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  error?: boolean;
}

const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { error = false, className = '', children, ...props },
  ref
) {
  return (
    <select
      ref={ref}
      className={[
        'block w-full cursor-pointer rounded-[var(--radius-md)] border border-nb-border-subtle bg-nb-bg px-3 py-2 text-[0.875rem] text-nb-text transition-colors',
        'hover:border-nb-accent/30 focus:border-nb-accent focus:outline-none focus:ring-2 focus:ring-nb-focus focus:ring-offset-0',
        error ? 'border-red-500 focus:ring-red-500' : 'border-nb-border',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...props}
    >
      {children}
    </select>
  );
});

export default Select;
