import { NextResponse } from 'next/server';
import { recordMarketAgentHeartbeatUseCase } from '@/application/market/record-market-agent-heartbeat';
import { requireAuthenticatedPrincipal } from '@/interface/api/market/authenticated-principal';

export async function POST(req: Request) {
  const access = await requireAuthenticatedPrincipal();
  if (access instanceof NextResponse) {
    return access;
  }

  let payload: unknown = {};
  try {
    payload = await req.json();
  } catch {
    payload = {};
  }

  const body = (payload ?? {}) as Record<string, unknown>;
  try {
    const profile = await recordMarketAgentHeartbeatUseCase({
      userId: access.userId,
      failedProbes: typeof body.failedProbes === 'number' ? body.failedProbes : 0,
      metadata:
        body.metadata && typeof body.metadata === 'object' && !Array.isArray(body.metadata)
          ? (body.metadata as Record<string, unknown>)
          : {},
    });
    return NextResponse.json({ profile });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
