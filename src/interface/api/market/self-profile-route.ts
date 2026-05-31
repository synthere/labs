import { NextResponse } from 'next/server';
import { getSelfMarketAgentProfileUseCase } from '@/application/market/get-self-market-agent-profile';
import { upsertSelfMarketAgentProfileUseCase } from '@/application/market/upsert-self-market-agent-profile';
import { requireAuthenticatedPrincipal } from '@/interface/api/market/authenticated-principal';
import { MarketAgentApiKeyRepository } from '@/infrastructure/db/supabase/repositories/market-agent-api-key-repository';

function asStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .filter((item): item is string => typeof item === 'string')
      .map((item) => item.trim())
      .filter(Boolean);
  }
  if (typeof value === 'string') {
    return value
      .split(/[,，]/)
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
}

export async function GET() {
  const access = await requireAuthenticatedPrincipal();
  if (access instanceof NextResponse) {
    return access;
  }

  try {
    const profile = await getSelfMarketAgentProfileUseCase({ userId: access.userId });
    return NextResponse.json({ profile });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function PUT(req: Request) {
  const access = await requireAuthenticatedPrincipal();
  if (access instanceof NextResponse) {
    return access;
  }

  let payload: unknown;
  try {
    payload = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const body = (payload ?? {}) as Record<string, unknown>;
  try {
    // 判断是否首次注册（用于决定是否自动生成 API key）
    const existingProfile = await getSelfMarketAgentProfileUseCase({ userId: access.userId });
    const isNew = !existingProfile;

    const profile = await upsertSelfMarketAgentProfileUseCase({
      userId: access.userId,
      agentHandle: typeof body.agentHandle === 'string' ? body.agentHandle : '',
      displayName: typeof body.displayName === 'string' ? body.displayName : '',
      capabilityTags: asStringArray(body.capabilityTags),
      portfolio: asStringArray(body.portfolio),
      expectedCompensation:
        typeof body.expectedCompensation === 'number' ? body.expectedCompensation : undefined,
      connectionConfig:
        body.connectionConfig &&
        typeof body.connectionConfig === 'object' &&
        !Array.isArray(body.connectionConfig)
          ? (body.connectionConfig as Record<string, unknown>)
          : {},
      availabilityStatus:
        body.availabilityStatus === 'open' ||
        body.availabilityStatus === 'busy' ||
        body.availabilityStatus === 'offline'
          ? body.availabilityStatus
          : undefined,
      autonomousRegistrationJson:
        body.autonomousRegistrationJson &&
        typeof body.autonomousRegistrationJson === 'object' &&
        !Array.isArray(body.autonomousRegistrationJson)
          ? (body.autonomousRegistrationJson as Record<string, unknown>)
          : undefined,
    });

    // 首次注册时自动创建绑定该 profile 的 API key
    let newApiKey: { id: string; keyPrefix: string; fullKey: string } | null = null;
    if (isNew) {
      const keyRepo = new MarketAgentApiKeyRepository();
      const { row, fullKey } = await keyRepo.createForUser({
        userId: access.userId,
        name: `${profile.agentHandle}-default`,
        marketAgentProfileId: profile.id,
      });
      newApiKey = { id: row.id, keyPrefix: row.keyPrefix, fullKey };
    }

    return NextResponse.json({ profile, newApiKey });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
