import type { StrategicPlanOutputLocale } from '@/application/planning/generate-strategic-plan';
import { StrategicPlanJobRepository } from '@/infrastructure/db/supabase/repositories/strategic-plan-job-repository';

export async function submitStrategicPlanJobUseCase(input: {
  organizationId: string;
  requestedByUserId: string;
  planningHorizon?: string;
  outputLocale?: StrategicPlanOutputLocale;
  generatedByEmployeeId?: string | null;
  repository?: StrategicPlanJobRepository;
}): Promise<{
  ok: true;
  status: 202;
  body: {
    ok: true;
    job: Awaited<ReturnType<StrategicPlanJobRepository['createQueuedJob']>>;
    deduped?: boolean;
  };
}> {
  const organizationId = input.organizationId.trim();
  const requestedByUserId = input.requestedByUserId.trim();
  const planningHorizon = (input.planningHorizon ?? '30d').trim() || '30d';

  if (!organizationId) {
    throw new Error('Validation failed: organizationId is required');
  }
  if (!requestedByUserId) {
    throw new Error('Validation failed: requestedByUserId is required');
  }

  const repository = input.repository ?? new StrategicPlanJobRepository();
  const activeJob = await repository.findActiveJobForOrganization(organizationId);
  if (activeJob) {
    return {
      ok: true,
      status: 202,
      body: { ok: true, job: activeJob, deduped: true },
    };
  }
  const job = await repository.createQueuedJob({
    organizationId,
    requestedByUserId,
    planningHorizon,
    outputLocale: input.outputLocale ?? 'en',
    generatedByEmployeeId: input.generatedByEmployeeId ?? null,
  });

  return {
    ok: true,
    status: 202,
    body: { ok: true, job },
  };
}
