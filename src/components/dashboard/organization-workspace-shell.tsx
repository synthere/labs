/**
 * @file organization-workspace-shell.tsx
 * @brief Vertical workspace nav + main slot for organization-related dashboard pages.
 */
'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import type { ReactNode } from 'react';
import { Suspense } from 'react';
import { useLanguage } from '@/lib/i18n/language-context';

type NavDef = {
  href: string;
  labelKey: string;
  match: (pathname: string, section: string | null) => boolean;
};

const WORKSPACE_NAV: NavDef[] = [
  {
    href: '/dashboard/organization',
    labelKey: 'dashboard.workspaceNav.overview',
    match: (pathname, section) =>
      pathname === '/dashboard/organization' && section !== 'settings',
  },
  {
    href: '/dashboard/organization/staffing',
    labelKey: 'dashboard.workspaceNav.staffing',
    match: (pathname) => pathname === '/dashboard/organization/staffing',
  },
  {
    href: '/dashboard/organization?section=settings',
    labelKey: 'dashboard.workspaceNav.settings',
    match: (pathname, section) =>
      pathname === '/dashboard/organization' && section === 'settings',
  },
];

function OrganizationWorkspaceNav() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const section = searchParams.get('section');
  const { t } = useLanguage();

  return (
    <nav
      className="w-full shrink-0 md:w-52 md:pt-1"
      aria-label={t('dashboard.workspaceNav.ariaLabel')}
    >
      <ul className="flex flex-row gap-1 overflow-x-auto pb-1 md:flex-col md:overflow-visible md:pb-0">
        {WORKSPACE_NAV.map((item) => {
          const active = item.match(pathname, section);
          return (
            <li key={item.href} className="shrink-0 md:shrink">
              <Link
                href={item.href}
                className={`block rounded-xl px-3 py-2.5 text-sm font-medium transition-colors md:py-2 ${
                  active
                    ? 'bg-nb-sidebar-item-active text-nb-accent shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]'
                    : 'text-nb-text-muted hover:bg-nb-sidebar-item-active hover:text-nb-text'
                }`}
              >
                {t(item.labelKey)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function OrganizationWorkspaceShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-6 md:flex-row md:items-start">
      <Suspense
        fallback={<div className="h-10 w-full shrink-0 animate-pulse rounded-xl bg-nb-border-subtle/40 md:h-auto md:w-52" />}
      >
        <OrganizationWorkspaceNav />
      </Suspense>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
