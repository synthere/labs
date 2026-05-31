import { processTaskRunJobUseCase } from '@/application/execution/process-task-run-job';
import { TaskRunJobRepository } from '@/infrastructure/db/supabase/repositories/task-run-job-repository';
import { createInternalWorkerSupabaseClient } from '@/lib/supabase/integration-clients';
import { OutboxEventPublisher } from '@/infrastructure/messaging/outbox/outbox-event-publisher';

export interface DrainTaskRunJobsResult {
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

export async function drainTaskRunJobsUseCase(limit: number): Promise<DrainTaskRunJobsResult> {
  const supabase = await createInternalWorkerSupabaseClient();
  const factory = async () => supabase;
  const repository = new TaskRunJobRepository(factory);
  const eventPublisher = new OutboxEventPublisher(factory);
  const safeLimit = Number.isFinite(limit) ? Math.max(1, Math.min(20, Math.floor(limit))) : 5;

  const jobs: DrainTaskRunJobsResult['jobs'] = [];
  let processed = 0;
  let succeeded = 0;
  let failed = 0;

  for (let i = 0; i < safeLimit; i += 1) {
    const claimed = await repository.claimNextQueuedJob();
    if (!claimed) {
      break;
    }
    processed += 1;
    const result = await processTaskRunJobUseCase(claimed.id, {
      repository,
      eventPublisher,
      assumeClaimed: true,
    });
    if (result.ok) {
      succeeded += 1;
      jobs.push({ id: claimed.id, status: 'succeeded' });
      continue;
    }
    failed += 1;
    jobs.push({ id: claimed.id, status: 'failed', error: result.body.error });
  }

  return { ok: true, processed, succeeded, failed, jobs };
}
