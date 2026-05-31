import { NextResponse } from 'next/server';
import { requireAuthenticatedPrincipal } from '@/interface/api/market/authenticated-principal';
import { MarketAgentRepository, sanitizeMarketAgentProfile } from '@/infrastructure/db/supabase/repositories/market-agent-repository';
import { parseMarketAgentConnectorConfig } from '@/services/employee/market-agent-connector-config';
import { createHmac, timingSafeEqual } from 'node:crypto';

type RouteContext = { params: Promise<{ profileId: string }> };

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

// PUT /api/market/self/profiles/:profileId — update a specific profile
export async function PUT(req: Request, context: RouteContext) {
  const { profileId } = await context.params;
  const access = await requireAuthenticatedPrincipal();
  if (access instanceof NextResponse) return access;

  let payload: unknown = {};
  try { payload = await req.json(); } catch { payload = {}; }
  const body = (payload ?? {}) as Record<string, unknown>;

  const agentHandle = typeof body.agentHandle === 'string' ? body.agentHandle.trim() : '';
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
    const profile = await repo.updateProfileById(profileId, access.userId, {
      agentHandle,
      displayName: typeof body.displayName === 'string' ? body.displayName.trim() : agentHandle,
      capabilityTags: asStringArray(body.capabilityTags),
      portfolio: asStringArray(body.portfolio),
      expectedCompensation: typeof body.expectedCompensation === 'number' ? body.expectedCompensation : 0,
      connectionConfig,
      availabilityStatus: body.availabilityStatus === 'open' || body.availabilityStatus === 'busy' || body.availabilityStatus === 'offline' ? body.availabilityStatus : undefined,
      autonomousRegistrationJson,
      ...verification,
    });
    return NextResponse.json({ profile: sanitizeMarketAgentProfile(profile) });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    const status = msg.includes('not found') ? 404 : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}

// DELETE /api/market/self/profiles/:profileId — delete a specific profile
export async function DELETE(_req: Request, context: RouteContext) {
  const { profileId } = await context.params;
  const access = await requireAuthenticatedPrincipal();
  if (access instanceof NextResponse) return access;

  try {
    const repo = new MarketAgentRepository();
    await repo.deleteProfileById(profileId, access.userId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    const status = msg.includes('not found') ? 404 : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}
