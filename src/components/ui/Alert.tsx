'use client';

import { type HTMLAttributes } from 'react';

export type AlertVariant = 'info' | 'success' | 'warning' | 'error';

const variantClassMap: Record<AlertVariant, string> = {
  info: 'nb-status-info',
  success: 'nb-status-success',
  warning: 'nb-status-warning',
  error: 'nb-status-error',
};

export interface AlertProps extends HTMLAttributes<HTMLDivElement> {
  variant?: AlertVariant;
}

export default function Alert({
  variant = 'info',
  className = '',
  ...props
}: AlertProps) {
  return (
    <div
      className={[
        'rounded-[var(--radius-md)] border border-nb-border-subtle px-4 py-3 text-sm',
        variantClassMap[variant],
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      role="status"
      {...props}
    />
  );
}
