import { OrganizationCharterRepository } from '@/infrastructure/db/supabase/repositories/organization-charter-repository';
import type { OrganizationCharterSnapshot } from '@/types/organization-charter';

export async function getOrganizationCharterUseCase(input: {
  organizationId: string;
  repository?: OrganizationCharterRepository;
}): Promise<OrganizationCharterSnapshot | null> {
  const organizationId = input.organizationId.trim();
  if (!organizationId) {
    throw new Error('Validation failed: organizationId is required');
  }

  const repository = input.repository ?? new OrganizationCharterRepository();
  return repository.getCurrentCharter(organizationId);
}
