import { NextResponse } from 'next/server';
import { MarketAgentRepository } from '@/infrastructure/db/supabase/repositories/market-agent-repository';
import { requireAuthenticatedPrincipal } from '@/interface/api/market/authenticated-principal';

export async function GET(req: Request) {
  const access = await requireAuthenticatedPrincipal();
  if (access instanceof NextResponse) {
    return access;
  }

  const url = new URL(req.url);
  const limitRaw = Number(url.searchParams.get('limit') ?? '');
  const limit = Number.isFinite(limitRaw) ? limitRaw : 50;

  try {
    const repository = new MarketAgentRepository();
    const requests = await repository.listOpenRecruitmentRequestsForMarket(limit);
    return NextResponse.json({ requests });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
