import { MarketAgentRepository } from '@/infrastructure/db/supabase/repositories/market-agent-repository';

export async function acceptRecruitmentOfferUseCase(input: {
  offerId: string;
  userId: string;
  repository?: MarketAgentRepository;
}) {
  const offerId = input.offerId.trim();
  const userId = input.userId.trim();
  if (!offerId) {
    throw new Error('Validation failed: offerId is required');
  }
  if (!userId) {
    throw new Error('Validation failed: userId is required');
  }

  const repository = input.repository ?? new MarketAgentRepository();
  return repository.acceptOfferForRegisteredUser({ offerId, userId });
}
