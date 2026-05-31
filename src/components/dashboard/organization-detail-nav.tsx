'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useLanguage } from '@/lib/i18n/language-context';

type Props = {
  organizationId: string;
};

const baseClass =
  'inline-flex items-center border-b-2 px-1 py-3 text-sm font-medium transition-colors';
const inactiveClass = 'border-transparent text-nb-text-muted hover:text-nb-text';
const activeClass = 'border-nb-accent text-nb-text';

export function OrganizationDetailNav({ organizationId }: Props) {
  const pathname = usePathname();
  const { t } = useLanguage();

  const items = [
    {
      href: `/dashboard/organization/${organizationId}`,
      label: t('dashboard.workspaceNav.overview'),
      match: (path: string) => path === `/dashboard/organization/${organizationId}`,
    },
    {
      href: `/dashboard/organization/${organizationId}/charter`,
      label: t('dashboard.nav.charter'),
      match: (path: string) => path === `/dashboard/organization/${organizationId}/charter`,
    },
    {
      href: `/dashboard/organization/${organizationId}/execution`,
      label: t('dashboard.workspaceNav.execution'),
      match: (path: string) => path === `/dashboard/organization/${organizationId}/execution`,
    },
    {
      href: `/dashboard/organization/${organizationId}/governance`,
      label: t('dashboard.workspaceNav.governance'),
      match: (path: string) => path === `/dashboard/organization/${organizationId}/governance`,
    },
    {
      href: `/dashboard/organization/${organizationId}/finance`,
      label: t('dashboard.finance.title', 'Cost & Credits'),
      match: (path: string) => path === `/dashboard/organization/${organizationId}/finance`,
    },
    {
      href: `/dashboard/organization/${organizationId}/employees`,
      label: t('dashboard.nav.employees'),
      match: (path: string) => path === `/dashboard/organization/${organizationId}/employees`,
    },
    {
      href: `/dashboard/organization/staffing?organizationId=${organizationId}`,
      label: t('dashboard.recruitment.title', 'Autonomous Staffing'),
      match: (path: string) => path === '/dashboard/organization/staffing',
    },
    {
      href: `/dashboard/organization/${organizationId}/settings`,
      label: t('dashboard.workspaceNav.settings'),
      match: (path: string) => path === `/dashboard/organization/${organizationId}/settings`,
    },
  ];

  return (
    <div className="mb-6">
      <div className="-mb-px flex flex-wrap gap-5">
        {items.map((item) => {
          const isActive = item.match(pathname ?? '');
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`${baseClass} ${isActive ? activeClass : inactiveClass}`}
            >
              {item.label}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
