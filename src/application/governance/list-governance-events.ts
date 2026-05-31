import { GovernanceEventRepository } from '@/infrastructure/db/supabase/repositories/governance-event-repository';
import type { GovernanceEvent } from '@/types/governance-event';

export async function listGovernanceEventsUseCase(input: {
  organizationId: string;
  limit?: number;
  repository?: GovernanceEventRepository;
}): Promise<GovernanceEvent[]> {
  const organizationId = input.organizationId.trim();
  if (!organizationId) {
    throw new Error('Validation failed: organizationId is required');
  }
  const repository = input.repository ?? new GovernanceEventRepository();
  return repository.listByOrganization(organizationId, input.limit ?? 20);
}
