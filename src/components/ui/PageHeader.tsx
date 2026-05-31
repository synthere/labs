'use client';

import { type HTMLAttributes, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { resolveShellAppSidebarRouteIcon } from '@/lib/navigation/shell-app-sidebar';

export interface PageHeaderProps extends HTMLAttributes<HTMLDivElement> {
  title: string;
  subtitle?: string;
  eyebrow?: ReactNode;
  note?: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
  variant?: 'card' | 'plain';
  icon?: ReactNode;
}

export default function PageHeader({
  title,
  subtitle,
  eyebrow,
  note,
  meta,
  actions,
  variant = 'card',
  icon,
  className = '',
  ...props
}: PageHeaderProps) {
  const pathname = usePathname();
  const helper = subtitle ?? note;
  const secondaryNote = subtitle && note ? note : null;
  const isPlain = variant === 'plain';
  const RouteIcon = resolveShellAppSidebarRouteIcon(pathname);
  const titleIcon = icon ?? <RouteIcon className="h-7 w-7 shrink-0 text-nb-text-muted" aria-hidden="true" />;

  return (
    <div
      className={[
        isPlain
          ? 'mb-6 flex flex-col gap-4 md:flex-row md:items-start md:justify-between'
          : 'mb-6 flex flex-col gap-5 rounded-[var(--radius-2xl)] bg-[linear-gradient(180deg,rgba(255,255,255,0.026),rgba(255,255,255,0.01))] px-5 py-5 shadow-[var(--shadow-card)] md:flex-row md:items-start md:justify-between md:px-6',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...props}
    >
      <div className={isPlain ? 'min-w-0 space-y-3' : 'min-w-0 space-y-4'}>

        {eyebrow ? (
          <div className="inline-flex w-fit items-center rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-nb-text-muted">
            {eyebrow}
          </div>
        ) : null}
        <div className="min-w-0">
          <h1 className="nb-page-title flex items-center gap-2.5">
            {titleIcon}
            <span className="min-w-0">{title}</span>
          </h1>
          {helper ? <p className="nb-page-subtitle max-w-3xl">{helper}</p> : null}
          {secondaryNote ? (
            <div className="mt-3 max-w-3xl text-xs leading-6 text-nb-text-muted/80">{secondaryNote}</div>
          ) : null}
        </div>
        {meta ? <div className="flex flex-wrap items-center gap-2">{meta}</div> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-3 md:justify-end">{actions}</div> : null}
    </div>
  );
}
