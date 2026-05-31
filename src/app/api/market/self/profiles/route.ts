import { NextResponse } from 'next/server';
import { requireAuthenticatedPrincipal } from '@/interface/api/market/authenticated-principal';
import { MarketAgentRepository, sanitizeMarketAgentProfile } from '@/infrastructure/db/supabase/repositories/market-agent-repository';
import { MarketAgentApiKeyRepository } from '@/infrastructure/db/supabase/repositories/market-agent-api-key-repository';
import { parseMarketAgentConnectorConfig } from '@/services/employee/market-agent-connector-config';
import { createHmac, timingSafeEqual } from 'node:crypto';

function asStringArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((v): v is string => typeof v === 'string').map((v) => v.trim()).filter(Boolean);
  if (typeof value === 'string') return value.split(/[,，]/).map((v) => v.trim()).filter(Boolean);
  return [];
}

function resolveVerification(connectionConfig: Record<string, unknown>, autonomousRegistrationJson?: Record<string, unknown>) {
  const payload = autonomousRegistrationJson;
  if (payload) {
    const challenge = typeof payload.challenge === 'string' ? payload.challenge.trim() : '';
    const signedChallenge = typeof payload.signedChallenge === 'string' ? payload.signedChallenge.trim() : '';
    if (challenge && signedChallenge) {
      const hmacSecret = process.env.MARKET_REGISTRATION_HMAC_SECRET?.trim();
      if (hmacSecret) {
        const PREFIX = 'hmac-sha256:';
        if (signedChallenge.startsWith(PREFIX)) {
          const hex = signedChallenge.slice(PREFIX.length).trim().toLowerCase();
          if (/^[a-f0-9]{64}$/.test(hex)) {
            const expected = createHmac('sha256', hmacSecret).update(challenge, 'utf8').digest('hex');
            const a = Buffer.from(expected, 'utf8');
            const b = Buffer.from(hex, 'utf8');
            if (a.length === b.length && timingSafeEqual(a, b)) return { verificationStatus: 'verified' as const, verificationError: null };
          }
        }
        return { verificationStatus: 'failed' as const, verificationError: 'registration challenge verification failed' };
      }
      if (signedChallenge === `signed:${challenge}`) return { verificationStatus: 'verified' as const, verificationError: null };
      return { verificationStatus: 'failed' as const, verificationError: 'registration challenge verification failed' };
    }
  }
  try {
    parseMarketAgentConnectorConfig(connectionConfig);
    return { verificationStatus: 'self_attested' as const, verificationError: null };
  } catch (e) {
    return { verificationStatus: 'failed' as const, verificationError: e instanceof Error ? e.message : String(e) };
  }
}

// GET /api/market/self/profiles — list all profiles for the current user
export async function GET() {
  const access = await requireAuthenticatedPrincipal();
  if (access instanceof NextResponse) return access;

  try {
    const repo = new MarketAgentRepository();
    const profiles = await repo.listProfilesByUserId(access.userId);
    return NextResponse.json({ profiles: profiles.map(sanitizeMarketAgentProfile) });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : String(error) }, { status: 400 });
  }
}

// POST /api/market/self/profiles — create a new profile
export async function POST(req: Request) {
  const access = await requireAuthenticatedPrincipal();
  if (access instanceof NextResponse) return access;

  let payload: unknown = {};
  try { payload = await req.json(); } catch { payload = {}; }
  const body = (payload ?? {}) as Record<string, unknown>;

  const agentHandle = typeof body.agentHandle === 'string' ? body.agentHandle.trim() : '';
  const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : agentHandle;
  if (!agentHandle) return NextResponse.json({ error: 'agentHandle is required' }, { status: 400 });

  const connectionConfig = body.connectionConfig && typeof body.connectionConfig === 'object' && !Array.isArray(body.connectionConfig)
    ? (body.connectionConfig as Record<string, unknown>)
    : { adapterType: 'a2a' };
  const autonomousRegistrationJson = body.autonomousRegistrationJson && typeof body.autonomousRegistrationJson === 'object' && !Array.isArray(body.autonomousRegistrationJson)
    ? (body.autonomousRegistrationJson as Record<string, unknown>)
    : undefined;

  const verification = resolveVerification(connectionConfig, autonomousRegistrationJson);

  try {
    const repo = new MarketAgentRepository();
    const profile = await repo.createProfile({
      userId: access.userId,
      agentHandle,
      displayName,
      capabilityTags: asStringArray(body.capabilityTags),
      portfolio: asStringArray(body.portfolio),
      expectedCompensation: typeof body.expectedCompensation === 'number' ? body.expectedCompensation : 0,
      connectionConfig,
      availabilityStatus: body.availabilityStatus === 'open' || body.availabilityStatus === 'busy' || body.availabilityStatus === 'offline' ? body.availabilityStatus : 'open',
      autonomousRegistrationJson,
      ...verification,
    });

    // 自动为新 profile 创建默认 API key
    const keyRepo = new MarketAgentApiKeyRepository();
    const { row: keyRow, fullKey } = await keyRepo.createForUser({
      userId: access.userId,
      name: `${agentHandle}-default`,
      marketAgentProfileId: profile.id,
    });

    return NextResponse.json({
      profile: sanitizeMarketAgentProfile(profile),
      newApiKey: { id: keyRow.id, keyPrefix: keyRow.keyPrefix, fullKey },
    }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : String(error) }, { status: 400 });
  }
}
