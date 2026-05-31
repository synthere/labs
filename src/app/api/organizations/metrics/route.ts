import { NextResponse } from 'next/server';
import { createSupabaseServer } from '@/lib/supabase/server';
import { OrganizationMetricsSnapshotRepository } from '@/infrastructure/db/supabase/repositories/organization-metrics-snapshot-repository';
import { OrganizationMetricsJobRepository } from '@/infrastructure/db/supabase/repositories/organization-metrics-job-repository';
import {
  emptyOrganizationDashboardMetrics,
  ORG_METRICS_STALE_AFTER_MS,
} from '@/lib/organization-metrics/map-snapshot-row';
import { resolveAllowedOrganizationsForMetrics } from '@/lib/organization-metrics/resolve-allowed-organizations-for-metrics';
import {
  buildMetricsAndListOrgIdsNeedingJob,
  tryBatchEnqueueMetricsJobs,
} from '@/lib/organization-metrics/metrics-enqueue-helpers';
import type { OrganizationMetricsResponse } from '@/types/organization-metrics';

function nowMs(): number {
  return (typeof performance !== 'undefined' && typeof performance.now === 'function')
    ? performance.now()
    : Date.now();
}

function shouldLogPerf(): boolean {
  return process.env.NODE_ENV !== 'production' || process.env.NEXT_PERF_LOG === '1';
}

function parseOrgIds(url: URL): string[] {
  const raw = url.searchParams.get('orgIds') ?? '';
  return raw
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
}

export async function GET(req: Request) {
  const requestStart = nowMs();
  const supabase = await createSupabaseServer();
  const authStart = nowMs();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();
  const authDuration = nowMs() - authStart;

  if (userError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const url = new URL(req.url);
  const requestedOrgIds = parseOrgIds(url);

  const orgQueryStart = nowMs();
  const resolved = await resolveAllowedOrganizationsForMetrics(supabase, user.id, requestedOrgIds);
  const orgQueryDuration = nowMs() - orgQueryStart;

  if (!resolved.ok) {
    return NextResponse.json({ error: resolved.message }, { status: resolved.status });
  }

  const { allowedOrganizations } = resolved;

  const clientFactory = async () => supabase;
  const snapshotRepository = new OrganizationMetricsSnapshotRepository(clientFactory);
  const jobRepository = new OrganizationMetricsJobRepository(clientFactory);

  const metricsStart = nowMs();
  let snapshotReadFailed = false;
  let snapshots: Awaited<ReturnType<OrganizationMetricsSnapshotRepository['listByOrganizationIds']>> = [];
  try {
    snapshots = await snapshotRepository.listByOrganizationIds(
      allowedOrganizations.map((org) => org.id),
    );
  } catch {
    snapshotReadFailed = true;
    snapshots = [];
  }
  const snapshotMap = new Map(snapshots.map((item) => [item.organizationId, item]));

  const {
    metrics,
    orgIdsNeedingJob,
    snapshotHitCount,
    snapshotMissCount,
    snapshotStaleCount,
  } = buildMetricsAndListOrgIdsNeedingJob(
    allowedOrganizations,
    snapshotMap,
    ORG_METRICS_STALE_AFTER_MS,
    emptyOrganizationDashboardMetrics,
  );

  const snapshotUpdatedAtByOrgId: Record<string, string> = {};
  for (const org of allowedOrganizations) {
    const snap = snapshotMap.get(org.id);
    if (snap?.updatedAt) {
      snapshotUpdatedAtByOrgId[org.id] = snap.updatedAt;
    }
  }

  const queueStats = await tryBatchEnqueueMetricsJobs(jobRepository, user.id, orgIdsNeedingJob);
  const metricsDuration = nowMs() - metricsStart;

  const response: OrganizationMetricsResponse = {
    metrics,
    snapshotUpdatedAtByOrgId,
  };
  if (shouldLogPerf()) {
    const totalDuration = nowMs() - requestStart;
    console.info('[perf][api][organizations/metrics]', {
      requestedOrgCount: requestedOrgIds.length,
      allowedOrgCount: allowedOrganizations.length,
      authMs: Number(authDuration.toFixed(1)),
      orgQueryMs: Number(orgQueryDuration.toFixed(1)),
      metricsMs: Number(metricsDuration.toFixed(1)),
      snapshotHitCount,
      snapshotMissCount,
      snapshotStaleCount,
      snapshotReadFailed,
      refreshRequestedCount: queueStats.requestedCount,
      refreshAlreadyPendingCount: queueStats.alreadyPendingCount,
      refreshAttemptedCreateCount: queueStats.attemptedCreateCount,
      refreshCreatedCount: queueStats.createdCount,
      totalMs: Number(totalDuration.toFixed(1)),
    });
  }
  return NextResponse.json(response);
}
