/**
 * @file admin.ts
 * @brief Deprecated service-role client — removed in favor of user JWT + RLS.
 */

import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * @deprecated Service role bypasses RLS. Use `createSupabaseServer`, `createSupabaseWithAccessToken`,
 * `createInternalWorkerSupabaseClient`, or `createDiscordIntegrationSupabaseClient` instead.
 */
export function createSupabaseAdmin(): SupabaseClient {
  throw new Error(
    'createSupabaseAdmin is removed: set SUPABASE_JWT_SIGNING_PRIVATE_JWK (or legacy SUPABASE_JWT_SECRET), ' +
      'INTERNAL_WORKER_SUPABASE_USER_ID, DISCORD_INTEGRATION_SUPABASE_USER_ID, and apply ' +
      'supabase/migrations/20260328140000_*.sql (nexora_principals).',
  );
}
