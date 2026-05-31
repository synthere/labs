import { OrchestrationGraphRepository } from '@/infrastructure/db/supabase/repositories/orchestration-graph-repository';
import type { OrchestrationGraphSnapshot } from '@/types/orchestration-graph';

export async function getLatestOrchestrationGraphUseCase(input: {
  organizationId: string;
  repository?: OrchestrationGraphRepository;
}): Promise<OrchestrationGraphSnapshot | null> {
  const organizationId = input.organizationId.trim();
  if (!organizationId) {
    throw new Error('Validation failed: organizationId is required');
  }

  const repository = input.repository ?? new OrchestrationGraphRepository();
  return repository.getLatestGraph(organizationId);
}
