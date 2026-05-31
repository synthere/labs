import { MarketAgentRepository } from '@/infrastructure/db/supabase/repositories/market-agent-repository';
import type { RecruitmentOffer } from '@/types/market';

export async function listSelfRecruitmentOffersUseCase(input: {
  userId: string;
  repository?: MarketAgentRepository;
}): Promise<RecruitmentOffer[]> {
  const userId = input.userId.trim();
  if (!userId) {
    throw new Error('Validation failed: userId is required');
  }

  const repository = input.repository ?? new MarketAgentRepository();
  return repository.listOffersForRegisteredUser(userId);
}
