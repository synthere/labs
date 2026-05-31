/**
 * @file with-access-token.ts
 * @brief Supabase client that sends a user (or minted) access token on each request.
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { isLocalSqlitePersistence } from '@/lib/data-provider';
import { createLocalModePersistenceClient } from '@/lib/supabase/local-mode-persistence-client';
import { wrapSupabaseWithLocalPersistence } from '@/lib/supabase/with-local-sqlite-persistence';

/**
 * Cloud: anon key + Bearer JWT so PostgREST RLS runs as that subject.
 * Local: SQLite persistence only (no JWT; identity is established by route layer).
 */
export function createSupabaseWithAccessToken(accessToken: string): SupabaseClient {
  if (isLocalSqlitePersistence()) {
    void accessToken;
    return createLocalModePersistenceClient();
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !anonKey) {
    throw new Error(
      'createSupabaseWithAccessToken: NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY are required',
    );
  }
  if (!accessToken?.trim()) {
    throw new Error('createSupabaseWithAccessToken: accessToken is required');
  }

  return wrapSupabaseWithLocalPersistence(
    createClient(url, anonKey, {
      global: {
        headers: {
          Authorization: `Bearer ${accessToken.trim()}`,
        },
      },
      auth: { persistSession: false, autoRefreshToken: false },
    }),
  );
}
