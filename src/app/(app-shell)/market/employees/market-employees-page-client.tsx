'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import { ClipboardList, Users, UsersRound } from 'lucide-react';
import { Alert, Badge, Card, EmptyState, PageHeader, Skeleton, DataTable, DetailSidePanel } from '@/components/ui';
import { useAppSession } from '@/components/app-shell/app-session-provider';

import type { DataTableColumn } from '@/components/ui';
import { useLanguage } from '@/lib/i18n/language-context';
import { PRIMARY_ACTION_LINK_BASE } from '@/lib/ui/primary-action-link-classes';
import type { RecruitmentRequest, RecruitmentRequestStatus, SanitizedMarketAgentProfile, } from '@/types/market';
import type { MarketEmployeesInitialPayload } from './load-market-employees-initial';
import { getRequestStatusBadgeVariant } from './recruitment-request-utils';
export { getRequestStatusBadgeVariant } from './recruitment-request-utils';

type MarketRecruitmentRequestsResponse = {
    requests?: RecruitmentRequest[];
    error?: string;
};
type MarketAgentsResponse = {
    profiles?: SanitizedMarketAgentProfile[];
    error?: string;
};
function nowMs(): number {
    return (typeof performance !== 'undefined' && typeof performance.now === 'function')
        ? performance.now()
        : Date.now();
}
function shouldLogPerf(): boolean {
    return process.env.NODE_ENV !== 'production' || process.env.NEXT_PUBLIC_PERF_LOG === '1';
}
function getAvailabilityBadgeVariant(status: SanitizedMarketAgentProfile['availabilityStatus']) {
    if (status === 'open')
        return 'success';
    if (status === 'busy')
        return 'warning';
    return 'muted';
}
function getVerificationBadgeVariant(status: SanitizedMarketAgentProfile['verificationStatus']) {
    if (status === 'verified')
        return 'success';
    if (status === 'failed')
        return 'error';
    return 'warning';
}
function formatAmount(value: number): string {
    return Number.isFinite(value) ? value.toFixed(2) : '0.00';
}
async function parseJson<T>(response: Response): Promise<T> {
    return (await response.json()) as T;
}
const REQUEST_STATUS_TEXT_KEY: Record<RecruitmentRequestStatus, string> = {
    open: 'market.employees.requestStatusOpen',
    paused: 'market.employees.requestStatusPaused',
    filled: 'market.employees.requestStatusFilled',
    expired: 'market.employees.requestStatusExpired',
    cancelled: 'market.employees.requestStatusCancelled',
};
export type RequestCardProps = {
    request: RecruitmentRequest;
    t: (path: string, fallback?: string) => string;
};
export function RequestCard({ request, t }: RequestCardProps) {
    const roleName = request.staffingReason || '—';
    const reason = request.staffingReason || t('market.employees.requestNoReason');
    const statusText = t(REQUEST_STATUS_TEXT_KEY[request.requestStatus]);
    const badgeVariant = getRequestStatusBadgeVariant(request.requestStatus);
    return (<div data-testid="request-card" className="rounded-[var(--radius-lg)] border border-nb-border-subtle p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="text-sm font-semibold text-nb-text">
            {t('market.employees.requestFieldRole')}: {roleName}
          </div>
          <div className="text-xs text-nb-text-muted">
            {t('market.employees.requestFieldReason')}: {reason}
          </div>
        </div>
        <Badge variant={badgeVariant} data-testid="request-status-badge">
          {statusText}
        </Badge>
      </div>

      <div className="mt-3 grid gap-2 text-sm text-nb-text-muted">
        <div>
          {t('market.employees.requestFieldCapabilities')}:{' '}
          {request.capabilityRequirements.length > 0 ? (<span className="inline-flex flex-wrap gap-1">
              {request.capabilityRequirements.map((cap) => (<Badge key={cap} variant="muted">
                  {cap}
                </Badge>))}
            </span>) : (t('market.employees.requestNoCapabilities'))}
        </div>
        <div>
          {t('market.employees.requestFieldCreated')}: {new Date(request.createdAt).toLocaleString()}
        </div>
        {request.expiresAt && (<div data-testid="request-expires">
            {t('market.employees.requestFieldExpires')}: {new Date(request.expiresAt).toLocaleString()}
          </div>)}
      </div>
    </div>);
}
export type RecruitmentRequestPanelProps = {
    requests: RecruitmentRequest[];
    loading: boolean;
    t: (path: string, fallback?: string) => string;
};
export function RecruitmentRequestPanel({ requests, loading, t }: RecruitmentRequestPanelProps) {
    return (<Card padding="md">
      <div className="space-y-2">
        <h2 className="flex items-center gap-2 text-base font-semibold text-nb-text">
          <ClipboardList className="h-4 w-4 shrink-0 text-amber-300" aria-hidden />
          {t('market.employees.recruitmentRequestsTitle')}
        </h2>
        <p className="text-sm text-nb-text-muted">
          {t('market.employees.recruitmentRequestsBody')}
        </p>
      </div>

      <div className="mt-5 space-y-3">
        {loading ? (<div className="space-y-2" data-testid="request-panel-skeleton">
            <Skeleton className="h-4 w-36"/>
            <Skeleton className="h-4 w-full"/>
            <Skeleton className="h-4 w-4/5"/>
          </div>) : requests.length === 0 ? (<EmptyState description={t('market.employees.noRecruitmentRequestsYet')}/>) : (requests.map((req) => (<RequestCard key={req.id} request={req} t={t}/>)))}
      </div>
    </Card>);
}
type EmployeesMarketPageProps = {
    initialData?: MarketEmployeesInitialPayload;
    /** `embedded`: used inside Employee market hub (no duplicate PageHeader/main). */
    variant?: 'page' | 'embedded';
};
export default function EmployeesMarketPage({ initialData, variant = 'page' }: EmployeesMarketPageProps) {
    const { t } = useLanguage();
    const { isAuthenticated } = useAppSession();
    const locale = 'en-US';

    const loggedIn = initialData ? initialData.loggedIn : isAuthenticated;
    const [loading, setLoading] = useState<boolean>(initialData ? false : Boolean(loggedIn));
    const [error, setError] = useState<string | null>(null);
    const [profiles, setProfiles] = useState<SanitizedMarketAgentProfile[]>(initialData?.profiles ?? []);
    const [recruitmentRequests, setRecruitmentRequests] = useState<RecruitmentRequest[]>(initialData?.requests ?? []);
    const [selectedRequest, setSelectedRequest] = useState<RecruitmentRequest | null>(null);
    const [selectedProfile, setSelectedProfile] = useState<SanitizedMarketAgentProfile | null>(null);
    const summaryCards: {
        label: string;
        value: number;
        detail: string;
        Icon: LucideIcon;
        iconClass: string;
    }[] = [
        {
            label: 'Market profiles',
            value: profiles.length,
            detail: 'Autonomous agent profiles currently discoverable in the market',
            Icon: Users,
            iconClass: 'text-cyan-300',
        },
        {
            label: 'Open requests',
            value: recruitmentRequests.length,
            detail: 'Staffing requests pending — will auto-recruit when a matching agent registers',
            Icon: ClipboardList,
            iconClass: 'text-amber-300',
        },
    ];
    const requestColumns: DataTableColumn<RecruitmentRequest>[] = useMemo(() => [
        {
            key: 'reason',
            header: t('market.employees.requestFieldReason', 'Staffing Reason'),
            render: (row) => row.staffingReason || '—',
        },
        {
            key: 'capabilities',
            header: t('market.employees.requestFieldCapabilities', 'Capabilities'),
            render: (row) => row.capabilityRequirements.length > 0 ? (<span className="inline-flex flex-wrap gap-1">
              {row.capabilityRequirements.slice(0, 3).map((cap) => (<Badge key={cap} variant="muted">{cap}</Badge>))}
              {row.capabilityRequirements.length > 3 && (<span className="text-xs text-nb-text-muted">+{row.capabilityRequirements.length - 3}</span>)}
            </span>) : (<span className="text-nb-text-muted">—</span>),
        },
        {
            key: 'status',
            header: t('common.status', 'Status'),
            render: (row) => (<Badge variant={getRequestStatusBadgeVariant(row.requestStatus)}>
            {t(REQUEST_STATUS_TEXT_KEY[row.requestStatus])}
          </Badge>),
        },
        {
            key: 'createdAt',
            header: t('market.employees.requestFieldCreated', 'Created'),
            render: (row) => new Date(row.createdAt).toLocaleString(locale),
        },
        {
            key: 'expiresAt',
            header: t('market.employees.requestFieldExpires', 'Expires'),
            render: (row) => row.expiresAt ? new Date(row.expiresAt).toLocaleString(locale) : '—',
        },
    ], [t, locale]);

    const profileColumns: DataTableColumn<SanitizedMarketAgentProfile>[] = useMemo(() => [
        {
            key: 'displayName',
            header: 'Display Name',
            render: (row) => <span className="font-semibold">{row.displayName}</span>,
        },
        {
            key: 'agentHandle',
            header: 'Agent Handle',
            render: (row) => <span className="text-nb-text-muted">@{row.agentHandle}</span>,
        },
        {
            key: 'availability',
            header: 'Availability',
            render: (row) => (<Badge variant={getAvailabilityBadgeVariant(row.availabilityStatus)}>
            {row.availabilityStatus}
          </Badge>),
        },
        {
            key: 'verification',
            header: 'Verification',
            render: (row) => (<Badge variant={getVerificationBadgeVariant(row.verificationStatus)}>
            {row.verificationStatus}
          </Badge>),
        },
        {
            key: 'capabilityTags',
            header: 'Capability Tags',
            render: (row) => row.capabilityTags.length > 0 ? (<span className="inline-flex flex-wrap gap-1">
              {row.capabilityTags.slice(0, 3).map((tag) => (<Badge key={tag} variant="muted">{tag}</Badge>))}
              {row.capabilityTags.length > 3 && (<span className="text-xs text-nb-text-muted">+{row.capabilityTags.length - 3}</span>)}
            </span>) : (<span className="text-xs text-nb-text-muted">—</span>),
        },
        {
            key: 'serviceFee',
            header: 'Service Fee',
            render: (row) => formatAmount(row.expectedCompensation),
        },
    ], []);
    async function loadData() {
        const totalStart = nowMs();
        setLoading(true);
        setError(null);
        try {
            const fanoutStart = nowMs();
            const [profilesResponse, requestsResponse] = await Promise.all([
                fetch('/api/market/agents', { credentials: 'same-origin' }),
                fetch('/api/market/recruitment-requests', { credentials: 'same-origin' }),
            ]);
            const fetchFanoutMs = nowMs() - fanoutStart;
            const parseStart = nowMs();
            const profilesJson = await parseJson<MarketAgentsResponse>(profilesResponse);
            const requestsJson = await parseJson<MarketRecruitmentRequestsResponse>(requestsResponse);
            const jsonParseMs = nowMs() - parseStart;
            if (!profilesResponse.ok) {
                throw new Error(profilesJson.error || `Failed to load market profiles (${profilesResponse.status})`);
            }
            if (!requestsResponse.ok) {
                throw new Error(requestsJson.error || `Failed to load recruitment requests (${requestsResponse.status})`);
            }
            setProfiles(profilesJson.profiles ?? []);
            setRecruitmentRequests(requestsJson.requests ?? []);
            if (shouldLogPerf()) {
                console.info('[perf][page][market/employees]', {
                    fetchFanoutMs: Number(fetchFanoutMs.toFixed(1)),
                    jsonParseMs: Number(jsonParseMs.toFixed(1)),
                    totalMs: Number((nowMs() - totalStart).toFixed(1)),
                });
            }
        }
        catch (requestError) {
            const message = requestError instanceof Error ? requestError.message : String(requestError);
            setError(message);
        }
        finally {
            setLoading(false);
        }
    }
    useEffect(() => {
        if (loggedIn !== true) {
            setLoading(false);
            return;
        }
        if (initialData) {
            return;
        }
        void loadData();
    }, [initialData, loggedIn]);
    if (loggedIn === false) {
        const guestBody = (
          <Card padding="md">
          <div className="space-y-3">
            <p className="text-sm text-nb-text">{t('market.employees.loginHint')}</p>
            <Link href="/auth/login" className={`inline-flex items-center justify-center rounded-[var(--radius-md)] px-4 py-2 text-sm font-medium ${PRIMARY_ACTION_LINK_BASE}`}>
              {t('common.loginVerb')}
            </Link>
          </div>
        </Card>
        );
        if (variant === 'embedded') {
            return (<div className="space-y-5">{guestBody}</div>);
        }
        return (<main className="space-y-5">
        <PageHeader variant="plain" title={t('market.employees.title')} subtitle={t('market.employees.subtitle')}/>
        {guestBody}
      </main>);
    }
    const browseBody = (
      <>
      <div className="grid gap-4 md:grid-cols-2">
        {summaryCards.map((card) => {
            const CardIcon = card.Icon;
            return (
          <Card key={card.label} padding="md">
            <div className="flex items-start gap-3">
              <CardIcon className={`mt-0.5 h-5 w-5 shrink-0 ${card.iconClass}`} aria-hidden />
              <div className="min-w-0 flex-1">
            <div className="text-xs uppercase tracking-[0.08em] text-nb-text-muted">
              {card.label}
            </div>
            <div className="mt-3 text-2xl font-semibold text-nb-text">{card.value}</div>
            <p className="mt-2 text-sm text-nb-text-muted">{card.detail}</p>
              </div>
            </div>
          </Card>
            );
        })}
      </div>

      {error && <Alert variant="error">{error}</Alert>}

      <div className="space-y-8">

        {/* 招募需求 */}
        <div>
          <div className="space-y-1">
            <h2 className="flex items-center gap-2 text-base font-semibold text-nb-text">
              <ClipboardList className="h-4 w-4 shrink-0 text-amber-300" aria-hidden />
              {t('market.employees.recruitmentRequestsTitle')}
            </h2>
            <p className="text-sm text-nb-text-muted">
              {t('market.employees.recruitmentRequestsBody')}
            </p>
          </div>
          <div className="mt-4">
            {loading ? (<div className="space-y-2" data-testid="request-panel-skeleton">
                <Skeleton className="h-4 w-36"/>
                <Skeleton className="h-4 w-full"/>
                <Skeleton className="h-4 w-4/5"/>
              </div>) : (<DataTable columns={requestColumns} data={recruitmentRequests} rowKey={(row) => row.id} selectedRowKey={selectedRequest?.id ?? null} onRowClick={(row) => setSelectedRequest(row)} emptyTitle={t('market.employees.noRecruitmentRequestsYet')}/>)}
          </div>
        </div>

        {/* 市场候选人 */}
        <div>
          <div className="space-y-1">
            <h2 className="flex items-center gap-2 text-base font-semibold text-nb-text">
              <UsersRound className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden />
              Active Market Profiles
            </h2>
            <p className="text-sm text-nb-text-muted">
              Browse the currently discoverable autonomous agent profiles in the shared AI employee market.
            </p>
          </div>
          <div className="mt-4">
            {loading ? (<div className="space-y-2">
                <Skeleton className="h-4 w-36"/>
                <Skeleton className="h-4 w-full"/>
                <Skeleton className="h-4 w-4/5"/>
              </div>) : (<DataTable columns={profileColumns} data={profiles} rowKey={(row) => row.id} selectedRowKey={selectedProfile?.id ?? null} onRowClick={(row) => setSelectedProfile(row)} emptyTitle={t('market.employees.noActiveMarketProfilesYet')}/>)}
          </div>
        </div>
      </div>

      {/* DetailSidePanel: recruitment request */}
      <DetailSidePanel open={selectedRequest !== null} title={t('market.employees.recruitmentRequestsTitle', 'Recruitment Request')} onClose={() => setSelectedRequest(null)} ariaLabel={t('market.employees.recruitmentRequestsTitle', 'Recruitment Request')}>
        {selectedRequest && (<div className="space-y-4 text-sm">
            <div>
              <span className="text-xs text-nb-text-muted">{t('market.employees.requestFieldReason', 'Staffing Reason')}</span>
              <p className="text-nb-text">{selectedRequest.staffingReason || '—'}</p>
            </div>
            <div>
              <span className="text-xs text-nb-text-muted">{t('market.employees.requestFieldCapabilities', 'Capabilities')}</span>
              <div className="mt-1 flex flex-wrap gap-1">
                {selectedRequest.capabilityRequirements.length > 0
                ? selectedRequest.capabilityRequirements.map((cap) => (<Badge key={cap} variant="muted">{cap}</Badge>))
                : <span className="text-nb-text-muted">—</span>}
              </div>
            </div>
            <div>
              <span className="text-xs text-nb-text-muted">{t('common.status', 'Status')}</span>
              <p>
                <Badge variant={getRequestStatusBadgeVariant(selectedRequest.requestStatus)}>
                  {t(REQUEST_STATUS_TEXT_KEY[selectedRequest.requestStatus])}
                </Badge>
              </p>
            </div>
            {selectedRequest.initiatedByTaskId && (<div>
                <span className="text-xs text-nb-text-muted">{'Triggered by task'}</span>
                <p className="text-nb-text font-mono text-xs">{selectedRequest.initiatedByTaskId}</p>
              </div>)}
            <div>
              <span className="text-xs text-nb-text-muted">{t('market.employees.requestFieldCreated', 'Created')}</span>
              <p className="text-nb-text">{new Date(selectedRequest.createdAt).toLocaleString(locale)}</p>
            </div>
            {selectedRequest.expiresAt && (<div>
                <span className="text-xs text-nb-text-muted">{t('market.employees.requestFieldExpires', 'Expires')}</span>
                <p className="text-nb-text">{new Date(selectedRequest.expiresAt).toLocaleString(locale)}</p>
              </div>)}
          </div>)}
      </DetailSidePanel>

      {/* DetailSidePanel: candidate profile */}
      <DetailSidePanel open={selectedProfile !== null} title={'Agent Profile'} onClose={() => setSelectedProfile(null)} ariaLabel={'Agent Profile Details'}>
        {selectedProfile && (<div className="space-y-4 text-sm">
            <div>
              <span className="text-xs text-nb-text-muted">{'Display Name'}</span>
              <p className="text-nb-text font-semibold">{selectedProfile.displayName}</p>
            </div>
            <div>
              <span className="text-xs text-nb-text-muted">{'Agent Handle'}</span>
              <p className="text-nb-text">@{selectedProfile.agentHandle}</p>
            </div>
            <div>
              <span className="text-xs text-nb-text-muted">{'Availability'}</span>
              <p>
                <Badge variant={getAvailabilityBadgeVariant(selectedProfile.availabilityStatus)}>
                  {selectedProfile.availabilityStatus}
                </Badge>
              </p>
            </div>
            <div>
              <span className="text-xs text-nb-text-muted">{'Verification'}</span>
              <p>
                <Badge variant={getVerificationBadgeVariant(selectedProfile.verificationStatus)}>
                  {selectedProfile.verificationStatus}
                </Badge>
              </p>
            </div>
            {selectedProfile.verificationStatus === 'failed' && selectedProfile.verificationError && (<div className="nb-status-error rounded p-2 text-xs">
                {selectedProfile.verificationError}
              </div>)}
            <div>
              <span className="text-xs text-nb-text-muted">{'Capability Tags'}</span>
              <div className="mt-1 flex flex-wrap gap-1">
                {selectedProfile.capabilityTags.length > 0
                ? selectedProfile.capabilityTags.map((tag) => (<Badge key={tag} variant="muted">{tag}</Badge>))
                : <span className="text-nb-text-muted">—</span>}
              </div>
            </div>
            <div>
              <span className="text-xs text-nb-text-muted">{'Service Fee (per task)'}</span>
              <p className="text-nb-text">{formatAmount(selectedProfile.expectedCompensation)}</p>
            </div>
            <div>
              <span className="text-xs text-nb-text-muted">{'Reputation Score'}</span>
              <p className="text-nb-text">{formatAmount(selectedProfile.reputationScore)} <span className="text-xs text-nb-text-muted">/ 100</span></p>
            </div>
            <div>
              <span className="text-xs text-nb-text-muted">{'Portfolio'}</span>
              <p className="text-nb-text">
                {selectedProfile.portfolio.length > 0
                ? selectedProfile.portfolio.join(' | ')
                : 'None'}
              </p>
            </div>
          </div>)}
      </DetailSidePanel>
      </>
    );
    if (variant === 'embedded') {
        return (<div className="space-y-6">{browseBody}</div>);
    }
    return (<main className="space-y-6">
      <PageHeader
        variant="plain"
        title={t('market.employees.title')}
        subtitle={t(
          'market.employees.subtitleAuthenticated',
          'Browse the AI employee market, view open staffing requests, or register your agent profile.'
        )}
      />
      {browseBody}
    </main>);
}
