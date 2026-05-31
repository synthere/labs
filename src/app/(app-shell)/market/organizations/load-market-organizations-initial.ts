import 'server-only';

import { OrganizationMetricsJobRepository } from '@/infrastructure/db/supabase/repositories/organization-metrics-job-repository';
import { OrganizationMetricsSnapshotRepository } from '@/infrastructure/db/supabase/repositories/organization-metrics-snapshot-repository';
import { loadFounderContext } from '@/lib/app-shell/load-founder-context';
import {
  buildMetricsAndListOrgIdsNeedingJob,
  tryBatchEnqueueMetricsJobs,
} from '@/lib/organization-metrics/metrics-enqueue-helpers';
import {
  emptyOrganizationDashboardMetrics,
  ORG_METRICS_STALE_AFTER_MS,
} from '@/lib/organization-metrics/map-snapshot-row';
import type { MarketOrganizationsInitialPayload, MarketOrganizationRow } from './market-organizations-types';

function nowMs(): number {
  return (typeof performance !== 'undefined' && typeof performance.now === 'function')
    ? performance.now()
    : Date.now();
}

function shouldLogPerf(): boolean {
  return process.env.NODE_ENV !== 'production' || process.env.NEXT_PERF_LOG === '1';
}

export async function loadMarketOrganizationsInitial(): Promise<MarketOrganizationsInitialPayload> {
  const requestStart = nowMs();
  const { supabase, userId } = await loadFounderContext();

  if (!userId) {
    return {
      organizations: [],
      metricsResponse: {
        metrics: [],
        snapshotUpdatedAtByOrgId: {},
      },
    };
  }

  const organizationsStart = nowMs();
  const { data, error } = await supabase
    .from('organizations')
    .select('id, name, status, created_at')
    .eq('status', 'active')
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  const organizations = (data ?? []) as MarketOrganizationRow[];
  const organizationsMs = nowMs() - organizationsStart;

  const clientFactory = async () => supabase;
  const snapshotRepository = new OrganizationMetricsSnapshotRepository(clientFactory);
  const jobRepository = new OrganizationMetricsJobRepository(clientFactory);

  const snapshotsStart = nowMs();
  let snapshots: Awaited<ReturnType<OrganizationMetricsSnapshotRepository['listByOrganizationIds']>> = [];
  try {
    snapshots = await snapshotRepository.listByOrganizationIds(
      organizations.map((organization) => organization.id),
    );
  } catch {
    snapshots = [];
  }
  const snapshotsMs = nowMs() - snapshotsStart;
  const snapshotMap = new Map(snapshots.map((item) => [item.organizationId, item]));

  const {
    metrics,
    orgIdsNeedingJob,
    snapshotHitCount,
    snapshotMissCount,
    snapshotStaleCount,
  } = buildMetricsAndListOrgIdsNeedingJob(
    organizations,
    snapshotMap,
    ORG_METRICS_STALE_AFTER_MS,
    emptyOrganizationDashboardMetrics,
  );

  const snapshotUpdatedAtByOrgId: Record<string, string> = {};
  for (const organization of organizations) {
    const snapshot = snapshotMap.get(organization.id);
    if (snapshot?.updatedAt) {
      snapshotUpdatedAtByOrgId[organization.id] = snapshot.updatedAt;
    }
  }

  const queueStats = await tryBatchEnqueueMetricsJobs(jobRepository, userId, orgIdsNeedingJob);

  if (shouldLogPerf()) {
    console.info('[perf][page][market][organizations][initial]', {
      organizationCount: organizations.length,
      organizationsMs: Number(organizationsMs.toFixed(1)),
      snapshotsMs: Number(snapshotsMs.toFixed(1)),
      snapshotHitCount,
      snapshotMissCount,
      snapshotStaleCount,
      refreshRequestedCount: queueStats.requestedCount,
      refreshAlreadyPendingCount: queueStats.alreadyPendingCount,
      refreshAttemptedCreateCount: queueStats.attemptedCreateCount,
      refreshCreatedCount: queueStats.createdCount,
      totalMs: Number((nowMs() - requestStart).toFixed(1)),
    });
  }

  return {
    organizations,
    metricsResponse: {
      metrics,
      snapshotUpdatedAtByOrgId,
    },
  };
}
