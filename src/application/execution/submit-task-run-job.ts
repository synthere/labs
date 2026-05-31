import { OutboxEventPublisher } from '@/infrastructure/messaging/outbox/outbox-event-publisher';
import type { ApplicationEventPublisher } from '@/application/shared/event-publisher';
import { TaskRunJobRepository } from '@/infrastructure/db/supabase/repositories/task-run-job-repository';

export interface SubmitTaskRunJobCommand {
  executionTaskId: string;
  requestedByUserId: string;
}

export async function submitTaskRunJobUseCase(
  command: SubmitTaskRunJobCommand,
  deps?: {
    repository?: TaskRunJobRepository;
    eventPublisher?: ApplicationEventPublisher;
  },
): Promise<
  | { ok: true; status: 202; body: { ok: true; job: Awaited<ReturnType<TaskRunJobRepository['createQueuedJob']>> } }
  | { ok: false; status: number; body: { error: string } }
> {
  const executionTaskId = command.executionTaskId.trim();
  const requestedByUserId = command.requestedByUserId.trim();
  if (!executionTaskId) {
    return { ok: false, status: 400, body: { error: 'executionTaskId is required' } };
  }
  if (!requestedByUserId) {
    return { ok: false, status: 400, body: { error: 'requestedByUserId is required' } };
  }

  const repository = deps?.repository ?? new TaskRunJobRepository();
  const eventPublisher = deps?.eventPublisher ?? new OutboxEventPublisher();

  try {
    const job = await repository.createQueuedJob({
      executionTaskId,
      requestedByUserId,
    });

    await eventPublisher.publish({
      name: 'task.run.queued',
      payload: {
        aggregateType: 'task-run-job',
        jobId: job.id,
        executionTaskId: job.executionTaskId,
        organizationId: job.organizationId,
        status: job.status,
      },
    });

    return { ok: true, status: 202, body: { ok: true, job } };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, status: 409, body: { error: message } };
  }
}
