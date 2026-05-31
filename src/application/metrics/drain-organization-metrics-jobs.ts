import { OrganizationMetricsJobRepository } from '@/infrastructure/db/supabase/repositories/organization-metrics-job-repository';
import { OrganizationMetricsSnapshotRepository } from '@/infrastructure/db/supabase/repositories/organization-metrics-snapshot-repository';
import { processOrganizationMetricsJobUseCase } from '@/application/metrics/process-organization-metrics-job';
import { createInternalWorkerSupabaseClient } from '@/lib/supabase/integration-clients';
import { runWithWorkflowDbClientAsync } from '@/lib/supabase/workflow-db-context';

function nowMs(): number {
  return (typeof performance !== 'undefined' && typeof performance.now === 'function')
    ? performance.now()
    : Date.now();
}

function shouldLogPerf(): boolean {
  return process.env.NODE_ENV !== 'production' || process.env.NEXT_PERF_LOG === '1';
}

export interface DrainOrganizationMetricsJobsResult {
  ok: true;
  processed: number;
  succeeded: number;
  failed: number;
  jobs: Array<{
    id: string;
    status: 'succeeded' | 'failed';
    error?: string;
  }>;
}

export async function drainOrganizationMetricsJobsUseCase(
  limit: number,
): Promise<DrainOrganizationMetricsJobsResult> {
  const requestStart = nowMs();
  const supabase = await createInternalWorkerSupabaseClient();
  return runWithWorkflowDbClientAsync(supabase, async () => {
    const factory = async () => supabase;
    const repository = new OrganizationMetricsJobRepository(factory);
    const snapshotRepository = new OrganizationMetricsSnapshotRepository(factory);
    const safeLimit = Number.isFinite(limit) ? Math.max(1, Math.min(20, Math.floor(limit))) : 5;
    let processed = 0;
    let succeeded = 0;
    let failed = 0;
    const jobs: DrainOrganizationMetricsJobsResult['jobs'] = [];

    for (let i = 0; i < safeLimit; i += 1) {
      const claimed = await repository.claimNextQueuedJob();
      if (!claimed) {
        break;
      }
      processed += 1;

      const result = await processOrganizationMetricsJobUseCase(claimed.id, {
        repository,
        snapshotRepository,
      });
      if (result.ok) {
        succeeded += 1;
        jobs.push({ id: claimed.id, status: 'succeeded' });
        continue;
      }
      failed += 1;
      jobs.push({
        id: claimed.id,
        status: 'failed',
        error: result.body.error,
      });
    }

    if (shouldLogPerf()) {
      console.info('[perf][metrics][drain]', {
        limit: safeLimit,
        processed,
        succeeded,
        failed,
        totalMs: Number((nowMs() - requestStart).toFixed(1)),
      });
    }

    return { ok: true, processed, succeeded, failed, jobs };
  });
}

