import { NextResponse } from 'next/server';
import { requireAuthenticatedPrincipal } from '@/interface/api/market/authenticated-principal';
import { MarketAgentApiKeyRepository } from '@/infrastructure/db/supabase/repositories/market-agent-api-key-repository';

type RouteContext = { params: Promise<{ keyId: string }> };

export async function DELETE(_req: Request, context: RouteContext) {
  const access = await requireAuthenticatedPrincipal();
  if (access instanceof NextResponse) {
    return access;
  }

  const { keyId } = await context.params;
  if (!keyId?.trim()) {
    return NextResponse.json({ error: 'keyId is required' }, { status: 400 });
  }

  try {
    const repo = new MarketAgentApiKeyRepository();
    await repo.revokeById(access.userId, keyId.trim());
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
