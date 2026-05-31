import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';

import { sqliteFrom, sqliteRpc } from '@/infrastructure/db/sqlite/postgrest-shim';
import { createLocalStorageShim } from '@/infrastructure/db/sqlite/storage-shim';

const storageShim = createLocalStorageShim();

let cached: SupabaseClient | null = null;

/**
 * Server-side SQLite-backed client with Supabase-shaped surface (from / rpc / storage).
 * No network, no JWT, no RLS — trusted local DB access.
 */
export function createLocalModePersistenceClient(): SupabaseClient {
  if (cached) {
    return cached;
  }
  cached = {
    from: (table: string) => sqliteFrom(table),
    rpc: (fn: string, params?: Record<string, unknown>) => sqliteRpc(fn, params),
    storage: storageShim,
  } as unknown as SupabaseClient;
  return cached;
}
