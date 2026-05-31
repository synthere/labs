import type { OrganizationMetricsJobRepository } from '@/infrastructure/db/supabase/repositories/organization-metrics-job-repository';
import type { OrganizationDashboardMetrics } from '@/types/organization-metrics';
import type { OrganizationMetricsSnapshot } from '@/types/organization-metrics-snapshot';

type MetricsOrganizationRef = {
  id: string;
};

export interface MetricsJobEnqueueStats {
  requestedCount: number;
  alreadyPendingCount: number;
  attemptedCreateCount: number;
  createdCount: number;
}

export function buildMetricsAndListOrgIdsNeedingJob(
  organizations: readonly MetricsOrganizationRef[],
  snapshotMap: Map<string, OrganizationMetricsSnapshot>,
  staleAfterMs: number,
  emptyMetrics: (orgId: string) => OrganizationDashboardMetrics,
): {
  metrics: OrganizationDashboardMetrics[];
  orgIdsNeedingJob: string[];
  snapshotHitCount: number;
  snapshotMissCount: number;
  snapshotStaleCount: number;
} {
  const orgIdsNeedingJob: string[] = [];
  let snapshotHitCount = 0;
  let snapshotMissCount = 0;
  let snapshotStaleCount = 0;

  const metrics = organizations.map((org) => {
    const snapshot = snapshotMap.get(org.id);
    if (!snapshot) {
      snapshotMissCount += 1;
      orgIdsNeedingJob.push(org.id);
      return emptyMetrics(org.id);
    }

    snapshotHitCount += 1;
    const ageMs = Date.now() - new Date(snapshot.updatedAt).getTime();
    if (Number.isFinite(ageMs) && ageMs > staleAfterMs) {
      snapshotStaleCount += 1;
      orgIdsNeedingJob.push(org.id);
    }

    return snapshot.metrics;
  });

  return {
    metrics,
    orgIdsNeedingJob: [...new Set(orgIdsNeedingJob)],
    snapshotHitCount,
    snapshotMissCount,
    snapshotStaleCount,
  };
}

export async function tryBatchEnqueueMetricsJobs(
  jobRepository: OrganizationMetricsJobRepository,
  userId: string,
  orgIdsNeedingJob: string[],
): Promise<MetricsJobEnqueueStats> {
  if (orgIdsNeedingJob.length === 0) {
    return {
      requestedCount: 0,
      alreadyPendingCount: 0,
      attemptedCreateCount: 0,
      createdCount: 0,
    };
  }

  try {
    const pending = await jobRepository.listOrganizationIdsWithPendingJobs(orgIdsNeedingJob);
    const toCreate = orgIdsNeedingJob.filter((id) => !pending.has(id));
    const createdCount = await jobRepository.createQueuedJobsForOrganizationsSafe(
      toCreate.map((organizationId) => ({ organizationId, requestedByUserId: userId })),
    );

    return {
      requestedCount: orgIdsNeedingJob.length,
      alreadyPendingCount: pending.size,
      attemptedCreateCount: toCreate.length,
      createdCount,
    };
  } catch {
    return {
      requestedCount: orgIdsNeedingJob.length,
      alreadyPendingCount: 0,
      attemptedCreateCount: 0,
      createdCount: 0,
    };
  }
}

