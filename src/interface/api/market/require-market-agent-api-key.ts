import { NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { hashMarketAgentApiKey } from '@/lib/market-agent-api-key-crypto';
import {
  resolveLocalMarketAgentApiKeyHash,
  touchLocalMarketAgentApiKeyHash,
} from '@/lib/auth/local-mode/market-api-key';
import { isLocalSqlitePersistence } from '@/lib/data-provider';
import { createSupabaseAnonClient } from '@/lib/supabase/anon-client';
import { createLocalModePersistenceClient } from '@/lib/supabase/local-mode-persistence-client';
import { mintSupabaseAuthenticatedJwt } from '@/lib/supabase/mint-user-jwt';
import { createSupabaseWithAccessToken } from '@/lib/supabase/with-access-token';

export type MarketAgentApiKeyAuthDeps = {
  /** Test hook: bypass DB RPC resolution */
  resolveKeyByFullKey?: (fullKey: string) => Promise<{ userId: string; profileId: string | null } | null>;
  /** Test hook: skip touch RPC */
  skipTouch?: boolean;
  /** Test hook: custom Supabase client for resolved user */
  supabaseForUserId?: (userId: string) => Promise<SupabaseClient>;
};

async function resolveKeyViaRpc(fullKey: string): Promise<{ userId: string; profileId: string | null } | null> {
  const keyHash = hashMarketAgentApiKey(fullKey);

  if (isLocalSqlitePersistence()) {
    return resolveLocalMarketAgentApiKeyHash(keyHash);
  }

  const anon = createSupabaseAnonClient();
  const { data, error } = await anon.rpc('resolve_market_agent_api_key', { p_key_hash: keyHash });
  if (error || data == null) {
    return null;
  }
  const row = Array.isArray(data) ? data[0] : data;
  const userId = (row as { registered_by_user_id?: string } | null)?.registered_by_user_id;
  if (!userId) return null;
  const profileId = (row as { market_agent_profile_id?: string | null } | null)?.market_agent_profile_id ?? null;
  return { userId, profileId };
}

async function touchKeyHash(keyHash: string): Promise<void> {
  if (isLocalSqlitePersistence()) {
    touchLocalMarketAgentApiKeyHash(keyHash);
    return;
  }
  const anon = createSupabaseAnonClient();
  await anon.rpc('touch_market_agent_api_key', { p_key_hash: keyHash });
}

async function supabaseForResolvedUser(userId: string): Promise<SupabaseClient> {
  if (isLocalSqlitePersistence()) {
    void userId;
    return createLocalModePersistenceClient();
  }
  return createSupabaseWithAccessToken(await mintSupabaseAuthenticatedJwt(userId));
}

export async function requireMarketAgentApiKeyUser(
  req: Request,
  deps?: MarketAgentApiKeyAuthDeps,
): Promise<{ userId: string; profileId: string | null; supabase: SupabaseClient } | NextResponse> {
  const auth = req.headers.get('authorization') ?? '';
  const m = /^Bearer\s+(.+)$/iu.exec(auth.trim());
  if (!m) {
    return NextResponse.json({ error: 'Missing or invalid Authorization Bearer token' }, { status: 401 });
  }

  const token = m[1].trim();
  const resolved = deps?.resolveKeyByFullKey
    ? await deps.resolveKeyByFullKey(token)
    : await resolveKeyViaRpc(token);

  if (!resolved) {
    return NextResponse.json({ error: 'Invalid or revoked API key' }, { status: 401 });
  }

  const { userId, profileId } = resolved;

  const keyHash = hashMarketAgentApiKey(token);
  if (!deps?.skipTouch) {
    await touchKeyHash(keyHash);
  }

  const supabase = deps?.supabaseForUserId
    ? await deps.supabaseForUserId(userId)
    : await supabaseForResolvedUser(userId);

  return { userId, profileId, supabase };
}
