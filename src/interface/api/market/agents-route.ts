import { NextResponse } from 'next/server';
import {
  MarketAgentRepository,
  sanitizeMarketAgentProfile,
} from '@/infrastructure/db/supabase/repositories/market-agent-repository';
import { requireAuthenticatedPrincipal } from '@/interface/api/market/authenticated-principal';

function getRepeatedQueryValues(searchParams: URLSearchParams, key: string): string[] {
  return searchParams.getAll(key).map((value) => value.trim()).filter(Boolean);
}

export async function GET(req: Request) {
  const access = await requireAuthenticatedPrincipal();
  if (access instanceof NextResponse) {
    return access;
  }

  const url = new URL(req.url);
  const requiredCapabilityTags = getRepeatedQueryValues(url.searchParams, 'capabilityTag');
  const minReputationScore = Number(url.searchParams.get('minReputationScore') ?? '');
  const maxExpectedCompensation = Number(url.searchParams.get('maxExpectedCompensation') ?? '');

  try {
    const repository = new MarketAgentRepository();
    const profiles = await repository.listActiveMarketProfiles({
      requiredCapabilityTags,
      minReputationScore: Number.isFinite(minReputationScore) ? minReputationScore : undefined,
      maxExpectedCompensation: Number.isFinite(maxExpectedCompensation)
        ? maxExpectedCompensation
        : undefined,
    });

    return NextResponse.json({
      profiles: profiles.map(sanitizeMarketAgentProfile),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
