'use client';

import { forwardRef, type InputHTMLAttributes } from 'react';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  error?: boolean;
}

const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { error = false, className = '', ...props },
  ref
) {
  return (
    <input
      ref={ref}
      className={[
        'block w-full rounded-[var(--radius-md)] border border-nb-border-subtle px-3 py-2 text-[0.875rem] text-nb-text transition-colors',
        'placeholder:text-nb-text-muted',
        'hover:border-nb-accent/30 focus:border-nb-accent focus:outline-none focus:ring-2 focus:ring-nb-focus focus:ring-offset-0',
        error
          ? 'border-red-500 focus:ring-red-500'
          : 'border-nb-border',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...props}
    />
  );
});

export default Input;
