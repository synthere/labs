import {
  MarketAgentRepository,
  sanitizeMarketAgentProfile,
} from '@/infrastructure/db/supabase/repositories/market-agent-repository';
import type { SanitizedMarketAgentProfile } from '@/types/market';

export async function getSelfMarketAgentProfileUseCase(input: {
  userId: string;
  repository?: MarketAgentRepository;
}): Promise<SanitizedMarketAgentProfile | null> {
  const userId = input.userId.trim();
  if (!userId) {
    throw new Error('Validation failed: userId is required');
  }

  const repository = input.repository ?? new MarketAgentRepository();
  const profile = await repository.getSelfProfile(userId);
  return profile ? sanitizeMarketAgentProfile(profile) : null;
}
