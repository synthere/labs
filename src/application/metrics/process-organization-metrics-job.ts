import { computeOrganizationDashboardMetrics } from '@/services/platform/metrics-tracking';
import { OrganizationMetricsJobRepository } from '@/infrastructure/db/supabase/repositories/organization-metrics-job-repository';
import { OrganizationMetricsSnapshotRepository } from '@/infrastructure/db/supabase/repositories/organization-metrics-snapshot-repository';
import { triggerStrategicReplanFromMetricsUseCase } from '@/application/planning/trigger-strategic-replan-from-metrics';

function nowMs(): number {
  return (typeof performance !== 'undefined' && typeof performance.now === 'function')
    ? performance.now()
    : Date.now();
}

function shouldLogPerf(): boolean {
  return process.env.NODE_ENV !== 'production' || process.env.NEXT_PERF_LOG === '1';
}

export async function processOrganizationMetricsJobUseCase(
  jobId: string,
  deps?: {
    repository?: OrganizationMetricsJobRepository;
    snapshotRepository?: OrganizationMetricsSnapshotRepository;
  },
): Promise<
  | { ok: true; status: 200; body: { ok: true } }
  | { ok: false; status: number; body: { error: string } }
> {
  const requestStart = nowMs();
  const normalizedJobId = jobId.trim();
  if (!normalizedJobId) {
    return { ok: false, status: 400, body: { error: 'jobId is required' } };
  }

  const repository = deps?.repository ?? new OrganizationMetricsJobRepository();
  const snapshotRepository = deps?.snapshotRepository ?? new OrganizationMetricsSnapshotRepository();

  try {
    const metricsJob = await repository.getById(normalizedJobId);
    if (!metricsJob) {
      return { ok: false, status: 404, body: { error: 'Organization metrics job not found' } };
    }

    const computeStart = nowMs();
    const metrics = await computeOrganizationDashboardMetrics(metricsJob.organizationId);
    const computeMs = nowMs() - computeStart;
    const previousSnapshotList = await snapshotRepository.listByOrganizationIds([
      metricsJob.organizationId,
    ]);
    const previousMetrics = previousSnapshotList[0]?.metrics ?? null;

    const snapshotStart = nowMs();
    await snapshotRepository.upsertSnapshot(metrics);
    const snapshotMs = nowMs() - snapshotStart;
    const replanStart = nowMs();
    const replan = await triggerStrategicReplanFromMetricsUseCase({
      organizationId: metricsJob.organizationId,
      currentMetrics: metrics,
      previousMetrics,
    });
    const replanMs = nowMs() - replanStart;

    const statusStart = nowMs();
    await repository.markSucceeded(normalizedJobId);
    const statusMs = nowMs() - statusStart;

    if (shouldLogPerf()) {
      console.info('[perf][metrics][job]', {
        jobId: normalizedJobId,
        organizationId: metricsJob.organizationId,
        computeMs: Number(computeMs.toFixed(1)),
        snapshotMs: Number(snapshotMs.toFixed(1)),
        replanMs: Number(replanMs.toFixed(1)),
        replanTriggered: replan.triggered,
        replanDeduped: replan.deduped,
        replanReasons: replan.reasons,
        statusMs: Number(statusMs.toFixed(1)),
        totalMs: Number((nowMs() - requestStart).toFixed(1)),
      });
    }

    return { ok: true, status: 200, body: { ok: true } };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    try {
      await repository.markFailed(normalizedJobId, message);
    } catch {
      // Ignore status update failure and return original processing error.
    }
    return { ok: false, status: 500, body: { error: message } };
  }
}

