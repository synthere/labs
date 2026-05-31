import { NextResponse } from 'next/server';
import { requireAuthenticatedPrincipal } from '@/interface/api/market/authenticated-principal';
import { MarketAgentApiKeyRepository } from '@/infrastructure/db/supabase/repositories/market-agent-api-key-repository';

export async function GET() {
  const access = await requireAuthenticatedPrincipal();
  if (access instanceof NextResponse) {
    return access;
  }

  try {
    const repo = new MarketAgentApiKeyRepository();
    const rows = await repo.listForUser(access.userId);
    return NextResponse.json({
      keys: rows.map((r) => ({
        id: r.id,
        name: r.name,
        keyPrefix: r.keyPrefix,
        marketAgentProfileId: r.marketAgentProfileId ?? null,
        createdAt: r.createdAt,
        revokedAt: r.revokedAt ?? null,
        lastUsedAt: r.lastUsedAt ?? null,
      })),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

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
  const name = typeof body.name === 'string' ? body.name : '';
  const marketAgentProfileId = typeof body.marketAgentProfileId === 'string' ? body.marketAgentProfileId.trim() || null : null;

  try {
    const repo = new MarketAgentApiKeyRepository();
    const { row, fullKey } = await repo.createForUser({ userId: access.userId, name, marketAgentProfileId });
    return NextResponse.json({
      id: row.id,
      name: row.name,
      keyPrefix: row.keyPrefix,
      marketAgentProfileId: row.marketAgentProfileId ?? null,
      /** Shown only once. */
      fullKey,
      createdAt: row.createdAt,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
