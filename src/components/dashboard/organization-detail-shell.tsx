'use client';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Badge, PageHeader } from '@/components/ui';

import { supabase } from '@/lib/supabase/client';
import { useLanguage } from '@/lib/i18n/language-context';
import { OrganizationDetailNav } from './organization-detail-nav';

type Props = {
  organizationId: string;
  section:
    | 'overview'
    | 'charter'
    | 'execution'
    | 'governance'
    | 'finance'
    | 'staffing'
    | 'settings'
    | 'employees';
  children: ReactNode;

  /** 服务端预取的组织摘要，传入时跳过客户端查询 */
  organization?: {
    id: string;
    name: string;
    status: string;
    createdAt: string;
  };
};

type OrganizationSummary = {
  id: string;
  name: string;
  status: string;
  createdAt: string;
};

export function OrganizationDetailShell({
  organizationId,
  section,
  children,
  organization: organizationProp,
}: Props) {
  const { t } = useLanguage();
  const [organization, setOrganization] = useState<OrganizationSummary | null>(organizationProp ?? null);
  const locale = 'en-US';

  useEffect(() => {
    if (organizationProp) {
      return;
    }
    let active = true;
    void supabase
      .from('organizations')
      .select('id, name, status, created_at')
      .eq('id', organizationId)
      .maybeSingle()
      .then(({ data }) => {
        if (!active || !data) {
          return;
        }
        const row = data as Record<string, unknown>;
        setOrganization({
          id: String(row.id ?? organizationId),
          name: String(row.name ?? organizationId),
          status: String(row.status ?? 'active'),
          createdAt: String(row.created_at ?? ''),
        });
      });
    return () => {
      active = false;
    };
  }, [organizationId, organizationProp]);

  const sectionTitle = useMemo(() => {
    if (section === 'overview') {
      return t('dashboard.workspaceNav.overview');
    }
    if (section === 'charter') {
      return t('dashboard.nav.charter');
    }
    if (section === 'execution') {
      return t('dashboard.workspaceNav.execution');
    }
    if (section === 'governance') {
      return t('dashboard.workspaceNav.governance');
    }
    if (section === 'finance') {
      return t('dashboard.finance.title', 'Cost & Credits');
    }
    if (section === 'staffing') {
      return t('dashboard.recruitment.title', 'Autonomous Staffing');
    }
    if (section === 'employees') {
      return t('dashboard.orgDetail.sectionEmployees');
    }
    return t('dashboard.workspaceNav.settings');
  }, [section, t]);

  const statusText = useMemo(() => {
    if (organization?.status === 'active') {
      return 'Active';
    }
    if (organization?.status === 'inactive') {
      return 'Inactive';
    }
    return organization?.status ?? '';
  }, [organization?.status]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={organization?.name ?? 'Organization Detail'}
        subtitle={sectionTitle}
        note={
          organization ? (
            <div className="flex flex-wrap items-center gap-2 text-sm text-nb-text-muted">
              <Badge variant={organization.status === 'active' ? 'success' : 'muted'}>{statusText}</Badge>
              {organization.createdAt ? (
                <span>
                  {'Created'} {new Date(organization.createdAt).toLocaleDateString(locale)}
                </span>
              ) : null}
            </div>
          ) : null
        }
        actions={
          <Link
            href="/dashboard/organization"
            className="inline-flex items-center justify-center rounded-[var(--radius-md)] bg-[#060608] px-3 py-2 text-sm font-medium text-nb-text-muted transition-colors hover:bg-white/[0.08] hover:text-nb-text"
          >
            {'Back to Organizations'}
          </Link>
        }
      />

      <OrganizationDetailNav organizationId={organizationId} />

      {children}
    </div>
  );
}
