import { TaskRunJobRepository } from '@/infrastructure/db/supabase/repositories/task-run-job-repository';

export async function getTaskRunJobUseCase(
  jobId: string,
  deps?: { repository?: TaskRunJobRepository },
): Promise<
  | { ok: true; status: 200; body: { ok: true; job: NonNullable<Awaited<ReturnType<TaskRunJobRepository['findById']>>> } }
  | { ok: false; status: 404; body: { error: string } }
> {
  const normalized = jobId.trim();
  if (!normalized) {
    return { ok: false, status: 404, body: { error: 'Task run job not found' } };
  }
  const repository = deps?.repository ?? new TaskRunJobRepository();
  const job = await repository.findById(normalized);
  if (!job) {
    return { ok: false, status: 404, body: { error: 'Task run job not found' } };
  }
  return { ok: true, status: 200, body: { ok: true, job } };
}
