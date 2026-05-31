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

function normalizeOrgIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item === 'string') {
      const trimmed = item.trim();
      if (trimmed.length > 0) {
        out.push(trimmed);
      }
    }
  }
  return [...new Set(out)];
}

export async function POST(req: Request) {
  const supabase = await createSupabaseServer();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const record = body as Record<string, unknown>;
  const requestedOrgIds = normalizeOrgIds(record.orgIds);
  if (requestedOrgIds.length === 0) {
    return NextResponse.json({ error: 'orgIds must be a non-empty array of strings' }, { status: 400 });
  }

  const resolved = await resolveAllowedOrganizationsForMetrics(supabase, user.id, requestedOrgIds);
  if (!resolved.ok) {
    return NextResponse.json({ error: resolved.message }, { status: resolved.status });
  }

  const { allowedOrganizations } = resolved;
  if (allowedOrganizations.length === 0) {
    return NextResponse.json({ queued: 0, requested: 0, alreadyPending: 0, attempted: 0 });
  }

  const clientFactory = async () => supabase;
  const snapshotRepository = new OrganizationMetricsSnapshotRepository(clientFactory);
  const jobRepository = new OrganizationMetricsJobRepository(clientFactory);

  let snapshots: Awaited<ReturnType<OrganizationMetricsSnapshotRepository['listByOrganizationIds']>> = [];
  try {
    snapshots = await snapshotRepository.listByOrganizationIds(
      allowedOrganizations.map((org) => org.id),
    );
  } catch {
    snapshots = [];
  }
  const snapshotMap = new Map(snapshots.map((item) => [item.organizationId, item]));

  const { orgIdsNeedingJob } = buildMetricsAndListOrgIdsNeedingJob(
    allowedOrganizations,
    snapshotMap,
    ORG_METRICS_STALE_AFTER_MS,
    emptyOrganizationDashboardMetrics,
  );

  const queueStats = await tryBatchEnqueueMetricsJobs(jobRepository, user.id, orgIdsNeedingJob);
  return NextResponse.json({
    queued: queueStats.createdCount,
    requested: queueStats.requestedCount,
    alreadyPending: queueStats.alreadyPendingCount,
    attempted: queueStats.attemptedCreateCount,
  });
}
