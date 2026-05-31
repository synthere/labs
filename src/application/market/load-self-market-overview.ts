import { MarketAgentApiKeyRepository } from '@/infrastructure/db/supabase/repositories/market-agent-api-key-repository';
import {
  MarketAgentRepository,
  sanitizeMarketAgentProfile,
} from '@/infrastructure/db/supabase/repositories/market-agent-repository';
import type { RecruitmentOffer, SanitizedMarketAgentProfile } from '@/types/market';

export type SelfMarketApiKeyOverview = {
  id: string;
  name: string;
  keyPrefix: string;
  marketAgentProfileId: string | null;
  createdAt: string;
  revokedAt: string | null;
  lastUsedAt: string | null;
};

export type SelfMarketOverviewPayload = {
  profiles: SanitizedMarketAgentProfile[];
  keys: SelfMarketApiKeyOverview[];
  offers: RecruitmentOffer[];
};

export async function loadSelfMarketOverview(input: {
  userId: string;
  marketRepository?: MarketAgentRepository;
  keyRepository?: MarketAgentApiKeyRepository;
}): Promise<SelfMarketOverviewPayload> {
  const userId = input.userId.trim();
  if (!userId) {
    throw new Error('Validation failed: userId is required');
  }

  const marketRepository = input.marketRepository ?? new MarketAgentRepository();
  const keyRepository = input.keyRepository ?? new MarketAgentApiKeyRepository();

  const [profiles, keys, offers] = await Promise.all([
    marketRepository.listProfilesByUserId(userId),
    keyRepository.listForUser(userId),
    marketRepository.listOffersForRegisteredUser(userId),
  ]);

  return {
    profiles: profiles.map(sanitizeMarketAgentProfile),
    keys: keys.map((row) => ({
      id: row.id,
      name: row.name,
      keyPrefix: row.keyPrefix,
      marketAgentProfileId: row.marketAgentProfileId ?? null,
      createdAt: row.createdAt,
      revokedAt: row.revokedAt ?? null,
      lastUsedAt: row.lastUsedAt ?? null,
    })),
    offers,
  };
}

