/**
 * @file data-provider.ts
 * @brief When DATA_PROVIDER=local, persistence uses SQLite and auth uses local email/password (no Supabase).
 */

export function isLocalSqlitePersistence(): boolean {
  const v = process.env.DATA_PROVIDER?.trim().toLowerCase();
  return v === 'local' || v === 'sqlite';
}

/**
 * Browser bundle: when NEXT_PUBLIC_DATA_PROVIDER is local/sqlite, wrap supabase client so .from/rpc/storage
 * POST to /api/local/persistence. Must align with DATA_PROVIDER on the server.
 */
export function isPublicLocalSqlitePersistence(): boolean {
  const v = process.env.NEXT_PUBLIC_DATA_PROVIDER?.trim().toLowerCase();
  return v === 'local' || v === 'sqlite';
}

/** Local deploy: SQLite persistence + cookie session auth (no Supabase Auth). */
export function isLocalAuthMode(): boolean {
  return isLocalSqlitePersistence();
}

export function isPublicLocalAuthMode(): boolean {
  return isPublicLocalSqlitePersistence();
}
