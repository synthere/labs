import 'server-only';

import { loadSelfMarketOverview } from '@/application/market/load-self-market-overview';
import type { SelfMarketOverviewPayload } from '@/application/market/load-self-market-overview';
import { loadFounderContext } from '@/lib/app-shell/load-founder-context';

export type MyAgentInitialPayload =
  | ({ loggedIn: true } & SelfMarketOverviewPayload)
  | {
      loggedIn: false;
      profiles: [];
      keys: [];
      offers: [];
    };

export async function loadMyAgentInitial(): Promise<MyAgentInitialPayload> {
  const requestStartedAt = Date.now();
  const { userId } = await loadFounderContext({ includeOrganizations: false });
  if (!userId) {
    return {
      loggedIn: false,
      profiles: [],
      keys: [],
      offers: [],
    };
  }

  const overview = await loadSelfMarketOverview({ userId });
  if (process.env.NODE_ENV !== 'production' || process.env.NEXT_PERF_LOG === '1') {
    console.info('[perf][page][my-agent][initial]', {
      profiles: overview.profiles.length,
      keys: overview.keys.length,
      offers: overview.offers.length,
      totalMs: Date.now() - requestStartedAt,
    });
  }
  return {
    loggedIn: true,
    ...overview,
  };
}

