'use client';

import { type HTMLAttributes, type ReactNode } from 'react';

export interface EmptyStateProps extends HTMLAttributes<HTMLDivElement> {
  title?: string;
  description?: string;
  icon?: ReactNode;
  action?: ReactNode;
  variant?: 'default' | 'minimal';
}

export default function EmptyState({
  title,
  description,
  icon,
  action,
  variant = 'default',
  className = '',
  ...props
}: EmptyStateProps) {
  return (
    <div
      className={[
        'text-center',
        variant === 'default'
          ? 'rounded-[var(--radius-lg)] border border-dashed border-nb-border-subtle bg-nb-sidebar-item-active px-5 py-12'
          : 'py-12',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...props}
    >
      {icon ? (
        <div className="mx-auto mb-4 inline-flex h-12 w-12 items-center justify-center rounded-full border border-white/10 bg-white/[0.06] text-nb-text-muted">
          {icon}
        </div>
      ) : null}

      {title ? <p className="text-sm font-medium text-nb-text">{title}</p> : null}

      {description ? (
        <p className="mx-auto mt-1.5 max-w-sm text-sm leading-6 text-nb-text-muted">{description}</p>
      ) : null}

      {action ? <div className="mt-5">{action}</div> : null}

      {!title && !description && !icon ? <p className="text-sm text-nb-text-muted">No data</p> : null}
    </div>
  );
}
