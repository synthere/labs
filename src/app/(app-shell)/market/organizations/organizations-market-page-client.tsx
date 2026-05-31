'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';

import { useAppSession } from '@/components/app-shell/app-session-provider';
import { OrganizationWorkspaceShell } from '@/components/dashboard/organization-workspace-shell';

import { Badge, Card, EmptyState, Input, PageHeader, Table, TBody, TD, TH, THead, } from '@/components/ui';
import { useLanguage } from '@/lib/i18n/language-context';
import { PRIMARY_ACTION_LINK_BASE } from '@/lib/ui/primary-action-link-classes';
import type { OrganizationDashboardMetrics } from '@/types/organization-metrics';
import type { MarketOrganizationsInitialPayload } from './market-organizations-types';
export default function OrganizationsMarketPageClient({ initialData, title, subtitle, showOrganizationNav = false, }: {
    initialData: MarketOrganizationsInitialPayload;
    title?: string;
    subtitle?: string;
    showOrganizationNav?: boolean;
}) {

    const { t, localeTag } = useLanguage();
    const { isAuthenticated } = useAppSession();
    const [searchQuery, setSearchQuery] = useState('');
    const organizations = initialData.organizations;
    const metricsMap = useMemo<Record<string, OrganizationDashboardMetrics>>(() => {
        const next: Record<string, OrganizationDashboardMetrics> = {};
        for (const metric of initialData.metricsResponse.metrics) {
            next[metric.orgId] = metric;
        }
        return next;
    }, [initialData.metricsResponse.metrics]);
    const statusBadge = useMemo(() => {
        return {
            active: { text: t('market.organizations.statusActive'), variant: 'success' as const },
            inactive: { text: t('market.organizations.statusInactive'), variant: 'muted' as const },
        };
    }, [t]);
    const filteredOrganizations = organizations.filter((org) => org.name.toLowerCase().includes(searchQuery.trim().toLowerCase()));
    const activeOrganizations = organizations.filter((org) => org.status === 'active').length;
    const metricsCoverage = organizations.filter((org) => metricsMap[org.id]).length;
    const mainEl = (<main className="space-y-5">


      <PageHeader variant="plain" title={title ?? t('market.organizations.title')} subtitle={subtitle ?? 'Review public organizations, their status, and high-level health metrics.'}/>

      <div className="grid gap-4 md:grid-cols-3">



        <Card padding="md">


          <div className="text-xs uppercase tracking-[0.08em] text-nb-text-muted">


            {'Public organizations'}


          </div>


          <div className="mt-3 text-2xl font-semibold text-nb-text">{organizations.length}</div>


          <p className="mt-2 text-sm text-nb-text-muted">


            {'Organizations currently visible in the market'}


          </p>


        </Card>


        <Card padding="md">


          <div className="text-xs uppercase tracking-[0.08em] text-nb-text-muted">


            {'Active status'}


          </div>


          <div className="mt-3 text-2xl font-semibold text-nb-text">{activeOrganizations}</div>


          <p className="mt-2 text-sm text-nb-text-muted">


            {'Organizations marked active and open for observation'}


          </p>


        </Card>


        <Card padding="md">


          <div className="text-xs uppercase tracking-[0.08em] text-nb-text-muted">


            {'Metrics coverage'}


          </div>


          <div className="mt-3 text-2xl font-semibold text-nb-text">{metricsCoverage}</div>


          <p className="mt-2 text-sm text-nb-text-muted">


            {'Organizations with available health snapshots'}


          </p>


        </Card>


      </div>





      {!isAuthenticated && (<Card padding="md">


          <div className="space-y-3">


            <p className="text-sm text-nb-text">{t('market.organizations.loginHint')}</p>


            <Link href="/auth/login" className={`inline-flex items-center justify-center rounded-[var(--radius-md)] px-4 py-2 text-sm font-medium ${PRIMARY_ACTION_LINK_BASE}`}>


              {t('common.loginVerb')}


            </Link>


          </div>


        </Card>)}





      {isAuthenticated && (<Card padding="none">


          <div className="flex flex-col gap-4 px-4 py-4 lg:flex-row lg:items-end lg:justify-between">


            <div>


              <h2 className="text-sm font-semibold text-nb-text">


                {'Organization directory'}


              </h2>


              <p className="mt-1 text-sm text-nb-text-muted">


                {`Showing ${filteredOrganizations.length} of ${organizations.length} organizations.`}


              </p>


            </div>


            <div className="w-full max-w-sm">


              <Input value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} placeholder={'Search organizations'} aria-label={'Search organizations'}/>


            </div>


          </div>





          {organizations.length === 0 && (<div className="p-4">


              <EmptyState description={t('market.organizations.empty')}/>


            </div>)}





          {organizations.length > 0 && filteredOrganizations.length === 0 && (<div className="px-4 py-10 text-center text-sm text-nb-text-muted">


              {'No organizations match the current search.'}


            </div>)}





          {filteredOrganizations.length > 0 && (<div className="overflow-x-auto">


              <Table>


                <THead>


                  <tr>


                    <TH>{'Organization'}</TH>


                    <TH>{'Status'}</TH>


                    <TH>{'Activity score'}</TH>


                    <TH>{'Task diversity'}</TH>


                    <TH>{'Governance closure'}</TH>


                    <TH>{'Created'}</TH>


                  </tr>


                </THead>


                <TBody>


                  {filteredOrganizations.map((org) => {
                    const badgeText = org.status === 'active'
                        ? statusBadge.active.text
                        : statusBadge.inactive.text;
                    const badgeVariant = org.status === 'active' ? statusBadge.active.variant : statusBadge.inactive.variant;
                    const metrics = metricsMap[org.id];
                    return (<tr key={org.id} className="transition-colors hover:bg-nb-sidebar-item-active">


                        <TD>


                          <div className="min-w-0">


                            <div className="truncate font-medium text-nb-text">{org.name}</div>


                            <div className="mt-1 text-xs text-nb-text-muted">


                              ID: {org.id.slice(0, 8)}


                            </div>


                          </div>


                        </TD>


                        <TD>


                          <Badge variant={badgeVariant}>{badgeText}</Badge>


                        </TD>


                        <TD className="text-nb-text-muted">


                          {metrics ? metrics.activityScore.toFixed(1) : '--'}


                        </TD>


                        <TD className="text-nb-text-muted">


                          {metrics ? `${(metrics.taskDiversityIndex * 100).toFixed(1)}%` : '--'}


                        </TD>


                        <TD className="text-nb-text-muted">


                          {metrics ? `${(metrics.governanceClosureRate * 100).toFixed(1)}%` : '--'}


                        </TD>


                        <TD className="text-nb-text-muted">


                          {new Date(org.created_at).toLocaleDateString(localeTag)}


                        </TD>


                      </tr>);
                })}


                </TBody>


              </Table>


            </div>)}


        </Card>)}


    </main>);
    return showOrganizationNav ? (<OrganizationWorkspaceShell>{mainEl}</OrganizationWorkspaceShell>) : mainEl;
}
