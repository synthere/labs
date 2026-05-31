import { OrganizationCharterRepository } from '@/infrastructure/db/supabase/repositories/organization-charter-repository';
import type { StrategicPlan } from '@/types/organization-charter';

export async function rejectStrategicPlanUseCase(input: {
  organizationId: string;
  planId: string;
  approverUserId: string;
  reason?: string;
  repository?: OrganizationCharterRepository;
}): Promise<StrategicPlan> {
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
  return repository.rejectStrategicPlan({
    organizationId,
    planId,
    approverUserId,
    reason: input.reason,
  });
}
