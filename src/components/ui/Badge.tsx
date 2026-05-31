'use client';

import { type HTMLAttributes } from 'react';

export type BadgeVariant = 'default' | 'success' | 'warning' | 'error' | 'muted';

const variantClasses: Record<BadgeVariant, string> = {
  default: 'text-nb-accent',
  success: 'nb-status-success',
  warning: 'nb-status-warning',
  error: 'nb-status-error',
  muted: 'text-nb-text-muted',
};

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
}

export default function Badge({
  variant = 'default',
  className = '',
  ...props
}: BadgeProps) {
  return (
    <span
      className={[
        'inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium',
        variantClasses[variant],
        className,
      ].join(' ')}
      {...props}
    />
  );
}
