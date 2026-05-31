import { OrganizationCharterRepository } from '@/infrastructure/db/supabase/repositories/organization-charter-repository';
import { OrchestrationGraphJobRepository } from '@/infrastructure/db/supabase/repositories/orchestration-graph-job-repository';
import type { OrchestrationGraphSnapshot } from '@/types/orchestration-graph';
import type { StrategicPlan } from '@/types/organization-charter';

export async function approveStrategicPlanUseCase(input: {
  organizationId: string;
  planId: string;
  approverUserId: string;
  repository?: OrganizationCharterRepository;
  orchestrationGraphJobRepository?: OrchestrationGraphJobRepository;
}): Promise<{
  strategicPlan: StrategicPlan;
  orchestrationGraph: OrchestrationGraphSnapshot | null;
  orchestrationGraphError?: string;
}> {
  const organizationId = input.organizationId.trim();
  const planId = input.planId.trim();
  const approverUserId = input.approverUserId.trim();

  if (!organizationId) {
    throw new Error('Validation failed: organizationId is required');
  }
  if (!planId) {
    throw new Error('Validation failed: planId is required');
  }
  if (!approverUserId) {
    throw new Error('Validation failed: approverUserId is required');
  }

  const repository = input.repository ?? new OrganizationCharterRepository();
  const existing = await repository.getStrategicPlanById(planId);
  if (!existing || existing.organizationId !== organizationId) {
    throw new Error('Strategic plan not found');
  }

  let strategicPlan: StrategicPlan;
  if (existing.status === 'pending_approval') {
    strategicPlan = await repository.approveStrategicPlan({
      organizationId,
      planId,
      approverUserId,
    });
  } else if (existing.status === 'approved') {
    strategicPlan = existing;
  } else {
    throw new Error('Only pending strategic plans can be approved');
  }

  const orchestrationGraph: OrchestrationGraphSnapshot | null = null;
  let orchestrationGraphError: string | undefined;
  try {
    const jobRepository = input.orchestrationGraphJobRepository ?? new OrchestrationGraphJobRepository();
    await jobRepository.enqueueOrchestrationGraphJob({
      organizationId,
      requestedByUserId: approverUserId,
    });
  } catch (error) {
    orchestrationGraphError = error instanceof Error ? error.message : String(error);
  }

  return {
    strategicPlan,
    orchestrationGraph,
    ...(orchestrationGraphError ? { orchestrationGraphError } : {}),
  };
}
