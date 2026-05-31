import { OrganizationCharterRepository } from '@/infrastructure/db/supabase/repositories/organization-charter-repository';
import type { StrategicPlan } from '@/types/organization-charter';

export async function getLatestStrategicPlanUseCase(input: {
  organizationId: string;
  repository?: OrganizationCharterRepository;
}): Promise<StrategicPlan | null> {
  const organizationId = input.organizationId.trim();
  if (!organizationId) {
    throw new Error('Validation failed: organizationId is required');
  }

  const repository = input.repository ?? new OrganizationCharterRepository();
  return repository.getLatestStrategicPlan(organizationId);
}
