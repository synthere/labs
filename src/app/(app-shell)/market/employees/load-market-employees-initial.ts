import 'server-only';

import { loadFounderContext } from '@/lib/app-shell/load-founder-context';
import {
  MarketAgentRepository,
  sanitizeMarketAgentProfile,
} from '@/infrastructure/db/supabase/repositories/market-agent-repository';
import type { RecruitmentRequest, SanitizedMarketAgentProfile } from '@/types/market';

export type MarketEmployeesInitialPayload = {
  loggedIn: boolean;
  profiles: SanitizedMarketAgentProfile[];
  requests: RecruitmentRequest[];
};

export async function loadMarketEmployeesInitial(): Promise<MarketEmployeesInitialPayload> {
  const { userId } = await loadFounderContext({ includeOrganizations: false });
  if (!userId) {
    return {
      loggedIn: false,
      profiles: [],
      requests: [],
    };
  }

  const repository = new MarketAgentRepository();
  const [profiles, requests] = await Promise.all([
    repository.listActiveMarketProfiles(),
    repository.listOpenRecruitmentRequestsForMarket(50),
  ]);

  return {
    loggedIn: true,
    profiles: profiles.map(sanitizeMarketAgentProfile),
    requests,
  };
}

