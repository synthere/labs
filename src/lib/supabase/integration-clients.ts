/**
 * @file integration-clients.ts
 * @brief DB clients for internal workers and Discord integration actors.
 */

import type { SupabaseClient } from '@supabase/supabase-js';

import { isLocalSqlitePersistence } from '@/lib/data-provider';
import { createLocalModePersistenceClient } from '@/lib/supabase/local-mode-persistence-client';
import { mintSupabaseAuthenticatedJwt } from '@/lib/supabase/mint-user-jwt';
import { createSupabaseWithAccessToken } from '@/lib/supabase/with-access-token';

export async function createInternalWorkerSupabaseClient(): Promise<SupabaseClient> {
  if (isLocalSqlitePersistence()) {
    return createLocalModePersistenceClient();
  }

  const userId = process.env.INTERNAL_WORKER_SUPABASE_USER_ID?.trim();
  if (!userId) {
    throw new Error(
      'createInternalWorkerSupabaseClient: INTERNAL_WORKER_SUPABASE_USER_ID is required (auth.users id for the worker principal; add row to nexora_principals)',
    );
  }
  const token = await mintSupabaseAuthenticatedJwt(userId);
  return createSupabaseWithAccessToken(token);
}

export async function createDiscordIntegrationSupabaseClient(): Promise<SupabaseClient> {
  if (isLocalSqlitePersistence()) {
    return createLocalModePersistenceClient();
  }

  const userId = process.env.DISCORD_INTEGRATION_SUPABASE_USER_ID?.trim();
  if (!userId) {
    throw new Error(
      'createDiscordIntegrationSupabaseClient: DISCORD_INTEGRATION_SUPABASE_USER_ID is required (auth.users id for Discord; add row to nexora_principals)',
    );
  }
  const token = await mintSupabaseAuthenticatedJwt(userId);
  return createSupabaseWithAccessToken(token);
}
