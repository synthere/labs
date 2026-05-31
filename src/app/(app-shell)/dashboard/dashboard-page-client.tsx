'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { ArrowRight, Sparkles } from 'lucide-react';
import { Card, PageHeader, Skeleton } from '@/components/ui';
import { formatCreditsAmount } from '@/lib/i18n/format-credits';
import { useLanguage } from '@/lib/i18n/language-context';
import { PRIMARY_ACTION_LINK_BASE } from '@/lib/ui/primary-action-link-classes';
import type {
  DashboardAggStats,
  DashboardInitialPayload,
  DashboardOrgLeaderboardItem,
  DashboardRecentOrchestrationTask,
  DashboardRecentRevenue,
} from './load-dashboard-initial';
import { DASHBOARD_ACTIVITY_FEED_LIMIT } from './dashboard-activity-feed-limit';
import { getWorkflowVariant } from './workflow-display';
import type { DashboardActivitySignal } from './activity-signal';

const DashboardKpiRibbon = dynamic(() => import('./dashboard-kpi-ribbon'), {
  ssr: false,
  loading: () => (
    <Skeleton className="h-[128px] w-full rounded-[var(--radius-2xl)]" />
  ),
});

const DashboardActivityCard = dynamic(() => import('./dashboard-activity-card'), {
  ssr: false,
  loading: () => (
    <Skeleton className="h-[380px] w-full rounded-[var(--radius-2xl)]" />
  ),
});

const DashboardOrgLeaderboard = dynamic(() => import('./dashboard-org-leaderboard'), {
  ssr: false,
  loading: () => (
    <Skeleton className="h-[280px] w-full rounded-[var(--radius-2xl)]" />
  ),
});

type Props = {
  initialData: DashboardInitialPayload;
};

export default function DashboardPageClient({ initialData }: Props) {
  const { t, localeTag } = useLanguage();
  const creditUnit = t('dashboard.finance.creditUnit');

  const organizations = initialData?.organizations ?? [];
  const orgNameById = useMemo(() => {
    const m = new Map<string, string>();
    for (const org of organizations) {
      m.set(org.id, org.name.trim() || org.id);
    }
    return m;
  }, [organizations]);

  const aggStats: DashboardAggStats = initialData?.aggStats ?? {
    totalEmployees: 0,
    started7d: 0,
    completed7d: 0,
    totalCreditsBalance: 0,
    creditsLedgerInTotal: 0,
    creditsLedgerOutTotal: 0,
  };

  const recentOrchestrationTasks: DashboardRecentOrchestrationTask[] =
    initialData?.recentOrchestrationTasks ?? [];
  const recentRevenues: DashboardRecentRevenue[] = initialData?.recentRevenues ?? [];
  const orgLeaderboard: DashboardOrgLeaderboardItem[] = initialData?.orgLeaderboard ?? [];

  const recentSignals = useMemo((): DashboardActivitySignal[] => {
    const orchestrationTaskSignals: DashboardActivitySignal[] = recentOrchestrationTasks.map(
      (task) => ({
        id: `orch-task-${task.id}`,
        kind: 'orchestrationTask',
        title: task.task_key,
        detail: `${task.executor_kind} · ${task.status}`,
        orgLine: `${t('dashboard.overview.activityOrgPrefix')}: ${orgNameById.get(task.organization_id) ?? task.organization_id.slice(0, 8)}`,
        timestamp: task.created_at,
        badge: t('dashboard.overview.activityBadgeOrchestration', 'Orchestration task'),
        variant: getWorkflowVariant(task.status),
        href: `/dashboard/organization/${task.organization_id}/execution`,
      }),
    );
    const creditImportSignals: DashboardActivitySignal[] = recentRevenues.map((revenue) => ({
      id: `credit-import-${revenue.id}`,
      kind: 'creditImport',
      title: formatCreditsAmount(Number(revenue.amount), localeTag, creditUnit),
      detail:
        revenue.source_description?.trim() || t('dashboard.overview.revenueImportFallback'),
      orgLine: `${t('dashboard.overview.activityOrgPrefix')}: ${orgNameById.get(revenue.organization_id) ?? revenue.organization_id.slice(0, 8)}`,
      timestamp: revenue.import_timestamp,
      badge: t('dashboard.overview.activityBadgeRevenue'),
      variant: 'success',
      href: `/dashboard/organization/${revenue.organization_id}/finance`,
    }));
    return [...orchestrationTaskSignals, ...creditImportSignals]
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, DASHBOARD_ACTIVITY_FEED_LIMIT);
  }, [creditUnit, orgNameById, recentOrchestrationTasks, recentRevenues, t]);

  if (organizations.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeader
          variant="plain"
          className="-mt-2 mb-5"
          title={t('dashboard.overview.title')}
          subtitle={t('dashboard.overview.welcomeNoOrgBody')}
        />

        <Card padding="lg" tone="accent">
          <div className="relative max-w-2xl space-y-4">
            <div className="inline-flex items-center gap-2 rounded-lg border border-nb-border-subtle bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-nb-text-muted">
              <Sparkles className="h-3.5 w-3.5 text-cyan-300" aria-hidden />
              {t('dashboard.overview.setupRequiredEyebrow')}
            </div>

            <h2 className="text-2xl font-semibold text-nb-text">
              {t('dashboard.overview.welcomeNoOrgTitle')}
            </h2>

            <p className="max-w-xl text-sm leading-relaxed text-nb-text-muted">
              {t('dashboard.overview.welcomeNoOrgDetail')}
            </p>

            <div className="pt-2">
              <Link
                href="/dashboard/onboarding"
                className={`inline-flex items-center gap-2 rounded-full px-5 py-3 text-sm font-medium ${PRIMARY_ACTION_LINK_BASE}`}
              >
                {t('dashboard.overview.createOrg')}
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        variant="plain"
        className="-mt-2 mb-4"
        title={t('dashboard.overview.title')}
        subtitle={t('dashboard.overview.subtitleWithOrgs')}
        actions={
          <Link
            href="/dashboard/organization"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-nb-text-muted transition-colors hover:text-nb-text"
          >
            {t('dashboard.overview.viewOrganizationsCta')}
            <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        }
      />

      <DashboardKpiRibbon stats={aggStats} organizationsCount={organizations.length} />

      <DashboardActivityCard
        workflowStatusCounts={initialData?.workflowStatusCounts ?? []}
        activitySignals={recentSignals}
        hasAnySignals={recentSignals.length > 0}
      />

      <DashboardOrgLeaderboard items={orgLeaderboard} />
    </div>
  );
}
