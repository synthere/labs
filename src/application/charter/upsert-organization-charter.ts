import { OrganizationCharterRepository } from '@/infrastructure/db/supabase/repositories/organization-charter-repository';
import { OrchestrationGraphRepository } from '@/infrastructure/db/supabase/repositories/orchestration-graph-repository';
import type {
  CharterPolicyDocument,
  OrganizationCharterSnapshot,
} from '@/types/organization-charter';

export async function upsertOrganizationCharterUseCase(input: {
  organizationId: string;
  actorUserId: string;
  vision: string;
  mission: string;
  domain: string;
  constraintsJson?: CharterPolicyDocument;
  budgetPolicyJson?: CharterPolicyDocument;
  successMetricsJson?: CharterPolicyDocument;
  governancePolicyJson?: CharterPolicyDocument;
  repository?: OrganizationCharterRepository;
  orchestrationGraphRepository?: Pick<OrchestrationGraphRepository, 'markLatestGraphNeedsRevalidation'>;
}): Promise<OrganizationCharterSnapshot> {
  const organizationId = input.organizationId.trim();
  const actorUserId = input.actorUserId.trim();

  if (!organizationId) {
    throw new Error('Validation failed: organizationId is required');
  }
  if (!actorUserId) {
    throw new Error('Validation failed: actorUserId is required');
  }

  const repository = input.repository ?? new OrganizationCharterRepository();
  const snapshot = await repository.upsertCurrentCharter({
    organizationId,
    actorUserId,
    vision: input.vision.trim(),
    mission: input.mission.trim(),
    domain: input.domain.trim(),
    constraintsJson: input.constraintsJson ?? {},
    budgetPolicyJson: input.budgetPolicyJson ?? {},
    successMetricsJson: input.successMetricsJson ?? {},
    governancePolicyJson: input.governancePolicyJson ?? {},
  });

  const orchestrationGraphRepository = input.orchestrationGraphRepository ?? new OrchestrationGraphRepository();
  await orchestrationGraphRepository.markLatestGraphNeedsRevalidation({
    organizationId,
    reason: 'charter_updated',
    triggeredByUserId: actorUserId,
  });

  return snapshot;
}
