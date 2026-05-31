'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import { Inbox, Megaphone } from 'lucide-react';
import { Alert, Badge, Button, Card, EmptyState, PageHeader, Table, TBody, TD, TH, THead, } from '@/components/ui';

import { useLanguage } from '@/lib/i18n/language-context';

import type { RecruitmentDashboardPayload } from '@/services/recruitment/load-recruitment-dashboard';
import type { RecruitmentInitialPayload } from './load-recruitment-initial';
const RecruitmentContractsPanel = dynamic(() => import('./recruitment-contracts-panel'));
type OrganizationRow = {
    id: string;
    name?: string | null;
};
type OfferRow = NonNullable<RecruitmentInitialPayload>['offers'][number];
type RequestRow = NonNullable<RecruitmentInitialPayload>['requests'][number];
type ContractRow = NonNullable<RecruitmentInitialPayload>['contracts'][number];
function getOfferVariant(status: OfferRow['offer_status']) {
    if (status === 'accepted')
        return 'success';
    if (status === 'open')
        return 'warning';
    if (status === 'rejected' || status === 'expired' || status === 'withdrawn')
        return 'error';
    return 'muted';
}
function getVerificationBadgeVariant(status: string | null | undefined) {
    if (status === 'verified')
        return 'success';
    if (status === 'failed')
        return 'error';
    if (status === 'self_attested')
        return 'warning';
    return 'muted';
}
function formatAmount(value: number | string | null | undefined): string {
    const numericValue = Number(value ?? 0);
    return Number.isFinite(numericValue) ? numericValue.toFixed(2) : '0.00';
}
function localizedRequestStatus(status: string, t: (key: string) => string): string {
    const keys: Record<string, string> = {
        open: 'dashboard.recruitment.requestStatusOpen',
        paused: 'dashboard.recruitment.requestStatusPaused',
        filled: 'dashboard.recruitment.requestStatusFilled',
        expired: 'dashboard.recruitment.requestStatusExpired',
        cancelled: 'dashboard.recruitment.requestStatusCancelled',
    };
    return t(keys[status] ?? 'dashboard.recruitment.unknownStatus');
}
function localizedOfferStatus(status: OfferRow['offer_status'], t: (key: string) => string): string {
    const keys: Record<OfferRow['offer_status'], string> = {
        open: 'dashboard.recruitment.offerStatusOpen',
        accepted: 'dashboard.recruitment.offerStatusAccepted',
        rejected: 'dashboard.recruitment.offerStatusRejected',
        expired: 'dashboard.recruitment.offerStatusExpired',
        withdrawn: 'dashboard.recruitment.offerStatusWithdrawn',
    };
    return t(keys[status] ?? 'dashboard.recruitment.unknownStatus');
}
interface RecruitmentReviewPageProps {
    initialData: RecruitmentInitialPayload;
    embeddedInOrganizationWorkspace?: boolean;
}
export default function RecruitmentReviewPage({
    initialData,
    embeddedInOrganizationWorkspace = false,
}: RecruitmentReviewPageProps) {

    const { t, localeTag } = useLanguage();
    const searchParams = useSearchParams();
    const preferredOrganizationId = searchParams.get('organizationId');
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [organizations, setOrganizations] = useState<OrganizationRow[]>(initialData?.organizations ?? []);
    const [selectedOrganizationId, setSelectedOrganizationId] = useState<string | null>(initialData?.selectedOrganizationId ?? null);
    const [offers, setOffers] = useState<OfferRow[]>(initialData?.offers ?? []);
    const [requests, setRequests] = useState<RequestRow[]>(initialData?.requests ?? []);
    const [contracts, setContracts] = useState<ContractRow[]>(initialData?.contracts ?? []);

    useEffect(() => {
        if (!preferredOrganizationId) {
            return;
        }
        setSelectedOrganizationId((currentSelectedOrganizationId) => {
            if (currentSelectedOrganizationId === preferredOrganizationId) {
                return currentSelectedOrganizationId;
            }
            if (organizations.some((organization) => organization.id === preferredOrganizationId)) {
                return preferredOrganizationId;
            }
            return currentSelectedOrganizationId;
        });
    }, [preferredOrganizationId, organizations]);

    const refreshOverview = useCallback(async () => {
        setRefreshing(true);
        setError(null);
        try {
            const response = await fetch('/api/recruitment-overview', {
                credentials: 'same-origin',
            });
            const parsed = await response.json();
            if (parsed === null || typeof parsed !== 'object') {
                throw new Error(response.statusText);
            }
            const json = parsed as RecruitmentDashboardPayload | { error?: string };
            if (!response.ok || !('organizations' in json)) {
                throw new Error(('error' in json && json.error) || response.statusText);
            }
            setOrganizations(json.organizations);
            setOffers(json.offers);
            setRequests(json.requests);
            setContracts(json.contracts);
            setSelectedOrganizationId((currentSelectedOrganizationId) => {
                if (currentSelectedOrganizationId && json.organizations.some((org) => org.id === currentSelectedOrganizationId)) {
                    return currentSelectedOrganizationId;
                }
                return json.selectedOrganizationId;
            });
        }
        catch (loadError) {
            setError(loadError instanceof Error ? loadError.message : String(loadError));
        }
        finally {
            setRefreshing(false);
        }
    }, []);
    const selectedOffers = useMemo(() => {
        if (!selectedOrganizationId) {
            return offers;
        }
        return offers.filter((offer) => offer.organization_id === selectedOrganizationId);
    }, [offers, selectedOrganizationId]);
    const selectedRequests = useMemo(() => {
        if (!selectedOrganizationId) {
            return requests;
        }
        return requests.filter((request) => request.organization_id === selectedOrganizationId);
    }, [requests, selectedOrganizationId]);
    const selectedContracts = useMemo(() => {
        if (!selectedOrganizationId) {
            return contracts;
        }
        return contracts.filter((contract) => contract.organization_id === selectedOrganizationId);
    }, [contracts, selectedOrganizationId]);
    const summary = useMemo(() => ({
        openOffers: selectedOffers.filter((offer) => offer.offer_status === 'open').length,
        acceptedOffers: selectedOffers.filter((offer) => offer.offer_status === 'accepted').length,
        activeContracts: selectedContracts.filter((contract) => contract.contract_status === 'active').length,
        pausedContracts: selectedContracts.filter((contract) => contract.contract_status === 'paused').length,
    }), [selectedContracts, selectedOffers]);
    return (<div className="space-y-6">

      <PageHeader variant="plain" title={t('dashboard.recruitment.title')} subtitle={t('dashboard.recruitment.subtitleDetail')} actions={<Button variant="outline" onClick={() => void refreshOverview()} loading={refreshing}>

            {t('dashboard.recruitment.refresh')}

          </Button>}/>

      <Alert variant="info" className="whitespace-pre-line">


        {t('dashboard.recruitment.infoAlert')}

      </Alert>



      {error && <Alert variant="error">{error}</Alert>}



      {organizations.length === 0 ? (<Card padding="md">

          <EmptyState description={t('dashboard.recruitment.orgEmpty')}/>

        </Card>) : (<>

          {!embeddedInOrganizationWorkspace ? (<div className="rounded-[var(--radius-md)] border border-nb-border-subtle px-4 py-4">

            <div className="text-xs uppercase tracking-[0.08em] text-nb-text-muted">

              {'Current organization scope'}

            </div>

            <div className="mt-3 flex flex-wrap gap-3">

              {organizations.map((organization) => (<Button key={organization.id} variant={selectedOrganizationId === organization.id ? 'primary' : 'outline'} size="sm" onClick={() => setSelectedOrganizationId(organization.id)}>

                  {organization.name?.trim() || organization.id}

                </Button>))}

            </div>

          </div>) : null}



          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">

            <Card padding="md">

              <div className="text-xs uppercase tracking-[0.08em] text-nb-text-muted">

                {t('dashboard.recruitment.statOpenOffers')}

              </div>

              <div className="mt-3 text-2xl font-semibold text-nb-text">{summary.openOffers}</div>

            </Card>

            <Card padding="md">

              <div className="text-xs uppercase tracking-[0.08em] text-nb-text-muted">

                {t('dashboard.recruitment.statAcceptedOffers')}

              </div>

              <div className="mt-3 text-2xl font-semibold text-nb-text">{summary.acceptedOffers}</div>

            </Card>

            <Card padding="md">

              <div className="text-xs uppercase tracking-[0.08em] text-nb-text-muted">

                {t('dashboard.recruitment.statActiveContracts')}

              </div>

              <div className="mt-3 text-2xl font-semibold text-nb-text">{summary.activeContracts}</div>

            </Card>

            <Card padding="md">

              <div className="text-xs uppercase tracking-[0.08em] text-nb-text-muted">

                {t('dashboard.recruitment.statPausedContracts')}

              </div>

              <div className="mt-3 text-2xl font-semibold text-nb-text">{summary.pausedContracts}</div>

            </Card>

          </div>



          <Card padding="none">

            <div className="space-y-1">

              <div className="px-4 py-4">

                <h2 className="text-sm font-semibold text-nb-text">
                  <Inbox className="mr-2 inline h-4 w-4 text-amber-300" aria-hidden />
                  {t('dashboard.recruitment.requestsTitle')}
                </h2>

                <p className="mt-1 text-sm text-nb-text-muted">{t('dashboard.recruitment.requestsSectionSubtitle')}</p>

              </div>

            </div>

            {selectedRequests.length === 0 ? (<div className="px-4 py-10">

                <EmptyState description={t('dashboard.recruitment.requestsEmptyForOrg')}/>

              </div>) : (<div className="overflow-x-auto">

                <Table className="min-w-[760px]">

                  <THead>

                    <tr>

                      <TH>岗位</TH>

                      <TH>原因</TH>

                      <TH>能力要求</TH>

                      <TH>状态</TH>

                      <TH>创建时间</TH>

                      <TH>到期时间</TH>

                    </tr>

                  </THead>

                  <TBody>

                    {selectedRequests.map((request) => (<tr key={request.id} className="transition-colors hover:bg-nb-row-hover">

                        <TD className="font-medium text-nb-text">{request.staffing_reason || '—'}</TD>

                        <TD className="max-w-[240px] text-sm text-nb-text-muted">{request.staffing_reason}</TD>

                        <TD className="max-w-[260px] text-sm text-nb-text-muted">

                          {Array.isArray(request.capability_requirements) && request.capability_requirements.length > 0
                        ? request.capability_requirements.join(', ')
                        : t('dashboard.recruitment.offerNoCapabilitiesDeclared')}

                        </TD>

                        <TD>

                          <Badge variant={request.request_status === 'open' ? 'warning' : 'muted'}>

                            {localizedRequestStatus(request.request_status, t)}

                          </Badge>

                        </TD>

                        <TD className="text-sm text-nb-text-muted">{new Date(request.created_at).toLocaleString(localeTag)}</TD>

                        <TD className="text-sm text-nb-text-muted">

                          {request.expires_at ? new Date(request.expires_at).toLocaleString(localeTag) : '—'}

                        </TD>

                      </tr>))}

                  </TBody>

                </Table>

              </div>)}

          </Card>



          <div className="grid gap-4 xl:grid-cols-[1.05fr,0.95fr]">

            <Card padding="none">

              <div className="px-4 py-4">

                <h2 className="text-sm font-semibold text-nb-text">
                  <Megaphone className="mr-2 inline h-4 w-4 text-cyan-300" aria-hidden />
                  {t('dashboard.recruitment.jobPostingsTitle')}
                </h2>

                <p className="mt-1 text-sm text-nb-text-muted">{t('dashboard.recruitment.offersSectionSubtitle')}</p>

              </div>



              {selectedOffers.length === 0 ? (<div className="px-4 py-10">

                  <EmptyState description={t('dashboard.recruitment.offersEmptyForOrg')}/>

                </div>) : (<div className="overflow-x-auto">

                  <Table className="min-w-[900px]">

                    <THead>

                      <tr>

                        <TH>岗位</TH>

                        <TH>候选供给</TH>

                        <TH>报价</TH>

                        <TH>能力要求</TH>

                        <TH>市场状态</TH>

                        <TH>要约状态</TH>

                        <TH>创建时间</TH>

                      </tr>

                    </THead>

                    <TBody>

                      {selectedOffers.map((offer) => (<tr key={offer.id} className="transition-colors hover:bg-nb-row-hover">

                          <TD className="font-medium text-nb-text">{offer.staffing_reason || '—'}</TD>

                          <TD className="text-sm text-nb-text-muted">

                            <div>{offer.market_agent_profiles?.display_name || t('dashboard.recruitment.unknownMarketAgent')}</div>

                            <div className="text-xs text-nb-text-muted">

                              {offer.market_agent_profiles?.agent_handle ? `@${offer.market_agent_profiles.agent_handle}` : '—'}

                            </div>

                          </TD>

                          <TD className="text-sm text-nb-text">{formatAmount(offer.proposed_compensation)}</TD>

                          <TD className="max-w-[240px] text-sm text-nb-text-muted">

                            {offer.capability_requirements?.length
                        ? offer.capability_requirements.join(', ')
                        : t('dashboard.recruitment.offerNoCapabilitiesDeclared')}

                          </TD>

                          <TD>

                            <div className="flex flex-wrap gap-2">

                              <Badge variant="muted">

                                {offer.market_agent_profiles?.availability_status || t('dashboard.recruitment.unknownStatus')}

                              </Badge>

                              <Badge variant={getVerificationBadgeVariant(offer.market_agent_profiles?.verification_status)}>

                                {offer.market_agent_profiles?.verification_status || t('dashboard.recruitment.unknownStatus')}

                              </Badge>

                            </div>

                          </TD>

                          <TD>

                            <Badge variant={getOfferVariant(offer.offer_status)}>

                              {localizedOfferStatus(offer.offer_status, t)}

                            </Badge>

                          </TD>

                          <TD className="text-sm text-nb-text-muted">

                            <div>{new Date(offer.created_at).toLocaleString(localeTag)}</div>

                            <div className="mt-1 text-xs text-nb-text-muted">

                              {offer.expires_at
                        ? `${t('dashboard.recruitment.offerLabelExpires')}: ${new Date(offer.expires_at).toLocaleString(localeTag)}`
                        : '—'}

                            </div>

                          </TD>

                        </tr>))}

                    </TBody>

                  </Table>

                </div>)}

            </Card>



            <RecruitmentContractsPanel contracts={selectedContracts}/>

          </div>

        </>)}

    </div>);
}
