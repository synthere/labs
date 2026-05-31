import { processStrategicPlanJobUseCase } from '@/application/planning/process-strategic-plan-job';
import { StrategicPlanJobRepository } from '@/infrastructure/db/supabase/repositories/strategic-plan-job-repository';
import { createInternalWorkerSupabaseClient } from '@/lib/supabase/integration-clients';
import { runWithWorkflowDbClientAsync } from '@/lib/supabase/workflow-db-context';

export interface DrainStrategicPlanJobsResult {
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

export async function drainStrategicPlanJobsUseCase(limit: number): Promise<DrainStrategicPlanJobsResult> {
  const supabase = await createInternalWorkerSupabaseClient();
  return runWithWorkflowDbClientAsync(supabase, async () => {
    const factory = async () => supabase;
    const repository = new StrategicPlanJobRepository(factory);
    const safeLimit = Number.isFinite(limit) ? Math.max(1, Math.min(20, Math.floor(limit))) : 5;
    let processed = 0;
    let succeeded = 0;
    let failed = 0;
    const jobs: DrainStrategicPlanJobsResult['jobs'] = [];

    for (let i = 0; i < safeLimit; i += 1) {
      const claimed = await repository.claimNextQueuedJob();
      if (!claimed) {
        break;
      }
      processed += 1;
      const result = await processStrategicPlanJobUseCase(claimed.id, { repository });
      if (result.ok) {
        succeeded += 1;
        jobs.push({ id: claimed.id, status: 'succeeded' });
      } else {
        failed += 1;
        jobs.push({ id: claimed.id, status: 'failed', error: result.body.error });
      }
    }

    return { ok: true, processed, succeeded, failed, jobs };
  });
}
