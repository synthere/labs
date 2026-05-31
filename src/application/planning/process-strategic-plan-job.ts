import {
  generateStrategicPlanUseCase,
  normalizeStrategicPlanOutputLocale,
} from '@/application/planning/generate-strategic-plan';
import { OrganizationCharterRepository } from '@/infrastructure/db/supabase/repositories/organization-charter-repository';
import { StrategicPlanJobRepository } from '@/infrastructure/db/supabase/repositories/strategic-plan-job-repository';

export async function processStrategicPlanJobUseCase(
  jobId: string,
  deps?: {
    repository?: StrategicPlanJobRepository;
    charterRepository?: OrganizationCharterRepository;
  },
): Promise<
  | {
      ok: true;
      status: 200;
      body: { ok: true; job: Awaited<ReturnType<StrategicPlanJobRepository['findById']>> };
    }
  | {
      ok: false;
      status: number;
      body: { error: string; job?: Awaited<ReturnType<StrategicPlanJobRepository['findById']>> };
    }
> {
  const normalizedJobId = jobId.trim();
  if (!normalizedJobId) {
    return { ok: false, status: 400, body: { error: 'jobId is required' } };
  }

  const repository = deps?.repository ?? new StrategicPlanJobRepository();
  const charterRepository = deps?.charterRepository ?? new OrganizationCharterRepository();

  try {
    const job = await repository.findById(normalizedJobId);
    if (!job) {
      return { ok: false, status: 404, body: { error: 'Strategic plan job not found' } };
    }

    if (job.status === 'succeeded') {
      return { ok: true, status: 200, body: { ok: true, job } };
    }

    const strategicPlan = await generateStrategicPlanUseCase({
      organizationId: job.organizationId,
      planningHorizon: job.planningHorizon,
      generatedByEmployeeId: job.generatedByEmployeeId ?? null,
      outputLocale: normalizeStrategicPlanOutputLocale(job.outputLocale),
      repository: charterRepository,
    });
    const succeeded = await repository.markSucceeded(job.id, strategicPlan.id);
    return { ok: true, status: 200, body: { ok: true, job: succeeded } };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    try {
      const failed = await repository.markFailed(normalizedJobId, message);
      return { ok: false, status: 409, body: { error: message, job: failed } };
    } catch {
      return { ok: false, status: 500, body: { error: message } };
    }
  }
}
