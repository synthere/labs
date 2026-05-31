import 'server-only';

import { getSqliteDatabase } from '@/infrastructure/db/sqlite/database';

export type ResolvedMarketAgentApiKey = {
  userId: string;
  profileId: string | null;
};

export function resolveLocalMarketAgentApiKeyHash(keyHash: string): ResolvedMarketAgentApiKey | null {
  const db = getSqliteDatabase();
  const row = db
    .prepare(
      `SELECT registered_by_user_id, market_agent_profile_id
       FROM market_agent_api_keys
       WHERE key_hash = ? AND revoked_at IS NULL
       LIMIT 1`,
    )
    .get(keyHash) as { registered_by_user_id: string; market_agent_profile_id: string | null } | undefined;

  if (!row?.registered_by_user_id) {
    return null;
  }

  return {
    userId: row.registered_by_user_id,
    profileId: row.market_agent_profile_id ?? null,
  };
}

export function touchLocalMarketAgentApiKeyHash(keyHash: string): void {
  const db = getSqliteDatabase();
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE market_agent_api_keys SET last_used_at = ? WHERE key_hash = ? AND revoked_at IS NULL`,
  ).run(now, keyHash);
}
