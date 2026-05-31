'use client';
import { useState, useMemo } from 'react';
import Link from 'next/link';
import { Building2, Gauge, Users } from 'lucide-react';
import { Alert, Badge, Card, Input, PageHeader, Select, Table, TBody, TD, TH, THead, } from '@/components/ui';
import { useLanguage } from '@/lib/i18n/language-context';
import { PRIMARY_ACTION_LINK_BASE, SECONDARY_GHOST_LINK_BASE } from '@/lib/ui/primary-action-link-classes';

import type { OrganizationDashboardMetrics } from '@/types/organization-metrics';
import type { OrgInitialRow } from './load-organizations-initial';
interface Props {
    organizations: OrgInitialRow[];
    orgMetrics: Record<string, OrganizationDashboardMetrics | null>;
    autonomousStaffingEmployeeCount: number;
}
export default function OrganizationPageClient({ organizations, orgMetrics, autonomousStaffingEmployeeCount }: Props) {

    const { t, localeTag } = useLanguage();
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
    const [message] = useState<{
        type: 'success' | 'error';
        text: string;
    } | null>(null);
    const filteredOrgs = useMemo(() => organizations.filter((org) => {
        const matchesQuery = searchQuery.trim().length === 0 ||
            org.name.toLowerCase().includes(searchQuery.trim().toLowerCase());
        const matchesStatus = statusFilter === 'all' || org.status === statusFilter;
        return matchesQuery && matchesStatus;
    }), [organizations, searchQuery, statusFilter]);
    const metricsCoverage = organizations.filter((org) => orgMetrics[org.id]).length;
    const activeCount = organizations.filter((org) => org.status === 'active').length;
    return (<div className="space-y-6">


      <PageHeader variant="plain" title={t('dashboard.org.title')} subtitle={'View organization status and available entries.'} actions={<Link href="/dashboard/onboarding" className={`inline-flex items-center justify-center rounded-[var(--radius-md)] px-4 py-2 text-sm font-medium ${PRIMARY_ACTION_LINK_BASE}`}>


            {t('dashboard.org.newOrg')}


          </Link>}/>



      <div className="grid gap-4 md:grid-cols-3">



        <Card padding="md">


          <div className="text-xs uppercase tracking-[0.08em] text-nb-text-muted">


            <Building2 className="mr-2 inline h-4 w-4 text-nb-text-muted" aria-hidden />{'Organizations'}


          </div>


          <div className="mt-3 flex items-end gap-3">


            <span className="text-2xl font-semibold text-nb-text">{organizations.length}</span>


            <span className="text-sm text-nb-text-muted">{`/ ${activeCount} active`}</span>


          </div>


          <div className="mt-2 text-sm text-nb-text-muted">


            {'Organizations created and managed by the current account, with active operating count.'}


          </div>


        </Card>


        <Card padding="md">


          <div className="text-xs uppercase tracking-[0.08em] text-nb-text-muted">


            <Users className="mr-2 inline h-4 w-4 text-violet-300" aria-hidden />{'Autonomous staffing employees'}


          </div>


          <div className="mt-3 text-2xl font-semibold text-nb-text">{autonomousStaffingEmployeeCount}</div>


          <div className="mt-2 text-sm text-nb-text-muted">


            {'Unique active employees currently under autonomous staffing contracts.'}


          </div>


        </Card>


        <Card padding="md">



          <div className="text-xs uppercase tracking-[0.08em] text-nb-text-muted">


            <Gauge className="mr-2 inline h-4 w-4 text-sky-300" aria-hidden />{'Metrics coverage'}


          </div>


          <div className="mt-3 text-2xl font-semibold text-nb-text">{metricsCoverage}</div>


          <div className="mt-2 text-sm text-nb-text-muted">


            {'Organizations with available health snapshots'}


          </div>


        </Card>


      </div>





      {message ? (<Alert variant={message.type === 'success' ? 'success' : 'error'} className="mb-6">


          {message.text}


        </Alert>) : null}





      {organizations.length === 0 ? (<Card padding="lg">


          <p className="text-center text-sm text-nb-text-muted">{t('dashboard.org.noOrgs')}</p>


        </Card>) : (<Card padding="none">


          <div className="flex flex-col gap-4 px-4 py-4 lg:flex-row lg:items-end lg:justify-between">


            <div>


              <h2 className="text-sm font-semibold text-nb-text">


                <Building2 className="mr-2 inline h-4 w-4 text-nb-text-muted" aria-hidden />{'Organization list'}


              </h2>


              <p className="mt-1 text-sm text-nb-text-muted">


                {`Showing ${filteredOrgs.length} of ${organizations.length} organizations, filterable by name and status.`}


              </p>


            </div>


            <div className="grid gap-3 sm:grid-cols-[minmax(220px,1fr)_180px]">


              <Input value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} placeholder={'Search organizations'} aria-label={'Search organizations'}/>


              <Select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as 'all' | 'active' | 'inactive')} aria-label={'Filter by status'}>


                <option value="all">{'All statuses'}</option>


                <option value="active">{t('dashboard.org.orgStatusActive')}</option>


                <option value="inactive">{t('dashboard.org.orgStatusInactive')}</option>


              </Select>


            </div>


          </div>





          {filteredOrgs.length === 0 ? (<div className="px-4 py-10 text-center text-sm text-nb-text-muted">


              {'No organizations match the current filters.'}


            </div>) : (<div className="overflow-x-auto">


              <Table>


                <THead>


                  <tr>


                    <TH>{'Organization'}</TH>


                    <TH>{'Status'}</TH>


                    <TH>{'Activity score'}</TH>


                    <TH>{'Governance closure'}</TH>


                    <TH>{t('dashboard.org.createdAt')}</TH>


                    <TH className="text-right">{'Action'}</TH>


                  </tr>


                </THead>


                <TBody>


                  {filteredOrgs.map((org) => {
                    const metrics = orgMetrics[org.id];
                    return (<tr key={org.id} className="transition-colors hover:bg-nb-row-hover">


                        <TD>


                          <div className="min-w-0">


                            <div className="truncate font-medium text-nb-text">{org.name}</div>


                            <div className="mt-1 text-xs text-nb-text-muted">


                              ID: {org.id.slice(0, 8)}


                            </div>


                          </div>


                        </TD>


                        <TD>


                          <Badge variant={org.status === 'active' ? 'success' : 'muted'}>


                            {org.status === 'active'
                            ? t('dashboard.org.orgStatusActive')
                            : t('dashboard.org.orgStatusInactive')}


                          </Badge>


                        </TD>


                        <TD className="text-nb-text-muted">


                          {metrics ? metrics.activityScore.toFixed(1) : '--'}


                        </TD>


                        <TD className="text-nb-text-muted">


                          {metrics ? `${(metrics.governanceClosureRate * 100).toFixed(1)}%` : '--'}


                        </TD>


                        <TD className="text-nb-text-muted">


                          {new Date(org.createdAt).toLocaleDateString(localeTag)}


                        </TD>


                        <TD className="text-right">


                          <Link href={`/dashboard/organization/${org.id}`} className={`inline-flex items-center justify-center rounded-[var(--radius-md)] px-3 py-2 text-sm font-medium ${SECONDARY_GHOST_LINK_BASE}`}>


                            {'Open workspace'}


                          </Link>


                        </TD>


                      </tr>);
                })}


                </TBody>


              </Table>


            </div>)}


        </Card>)}


    </div>);
}
