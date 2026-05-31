import { NextResponse } from 'next/server';
import { loadSelfMarketOverview } from '@/application/market/load-self-market-overview';
import { requireAuthenticatedPrincipal } from '@/interface/api/market/authenticated-principal';

export async function GET() {
  const requestStartedAt = Date.now();
  const access = await requireAuthenticatedPrincipal();
  if (access instanceof NextResponse) {
    return access;
  }

  try {
    const payload = await loadSelfMarketOverview({ userId: access.userId });
    if (process.env.NODE_ENV !== 'production' || process.env.NEXT_PUBLIC_PERF_LOG === '1') {
      console.info('[perf][api][market][self-overview]', {
        profiles: payload.profiles.length,
        keys: payload.keys.length,
        offers: payload.offers.length,
        totalMs: Date.now() - requestStartedAt,
      });
    }
    return NextResponse.json(payload);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

