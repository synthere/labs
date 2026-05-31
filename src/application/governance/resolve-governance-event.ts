import { GovernanceEventRepository } from '@/infrastructure/db/supabase/repositories/governance-event-repository';
import type { GovernanceEvent } from '@/types/governance-event';

export async function resolveGovernanceEventUseCase(input: {
  eventId: string;
  resolvedByUserId: string;
  status?: Extract<
    GovernanceEvent['status'],
    'internal_resolved' | 'escalated_to_founder' | 'resolved' | 'dismissed'
  >;
  resolutionNote?: string;
  repository?: GovernanceEventRepository;
}): Promise<GovernanceEvent> {
  const eventId = input.eventId.trim();
  const resolvedByUserId = input.resolvedByUserId.trim();
  if (!eventId || !resolvedByUserId) {
    throw new Error('Validation failed: eventId and resolvedByUserId are required');
  }
  const repository = input.repository ?? new GovernanceEventRepository();
  return repository.resolveEvent({
    eventId,
    resolvedByUserId,
    status: input.status ?? 'resolved',
    resolutionNote: input.resolutionNote,
  });
}
