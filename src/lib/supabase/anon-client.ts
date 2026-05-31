/**
 * @file anon-client.ts
 * @brief Server-side anon Supabase client (no user session) for SECURITY DEFINER RPCs.
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { isLocalSqlitePersistence } from '@/lib/data-provider';
import { createLocalModePersistenceClient } from '@/lib/supabase/local-mode-persistence-client';
import { wrapSupabaseWithLocalPersistence } from '@/lib/supabase/with-local-sqlite-persistence';

let cached: SupabaseClient | null = null;

export function createSupabaseAnonClient(): SupabaseClient {
  if (cached) {
    return cached;
  }

  if (isLocalSqlitePersistence()) {
    cached = createLocalModePersistenceClient();
    return cached;
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !anonKey) {
    throw new Error(
      'createSupabaseAnonClient: NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY are required',
    );
  }
  cached = wrapSupabaseWithLocalPersistence(
    createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    }),
  );
  return cached;
}
