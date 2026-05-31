import {
  MarketAgentRepository,
  sanitizeMarketAgentProfile,
} from '@/infrastructure/db/supabase/repositories/market-agent-repository';
import type { SanitizedMarketAgentProfile } from '@/types/market';

export async function recordMarketAgentHeartbeatUseCase(input: {
  userId: string;
  failedProbes?: number;
  metadata?: Record<string, unknown>;
  repository?: MarketAgentRepository;
}): Promise<SanitizedMarketAgentProfile> {
  const userId = input.userId.trim();
  if (!userId) {
    throw new Error('Validation failed: userId is required');
  }
  const repository = input.repository ?? new MarketAgentRepository();
  const profile = await repository.getSelfProfile(userId);
  if (!profile) {
    throw new Error('Self profile not found');
  }
  const failedProbes = Math.max(0, Math.floor(input.failedProbes ?? 0));
  if (failedProbes > 0) {
    await repository.applyHealthDecay({
      profileId: profile.id,
      failedProbes,
    });
  }
  const updated = await repository.recordHeartbeat({
    profileId: profile.id,
    status: failedProbes >= 3 ? 'missing' : failedProbes > 0 ? 'stale' : 'healthy',
    metadata: input.metadata ?? {},
  });
  return sanitizeMarketAgentProfile(updated);
}
