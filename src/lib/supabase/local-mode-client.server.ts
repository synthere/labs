import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';

import { getLocalAuthUserFromCookies } from '@/lib/auth/local-mode/auth-service';
import { createLocalModePersistenceClient } from '@/lib/supabase/local-mode-persistence-client';

/**
 * Server-side client for DATA_PROVIDER=local: SQLite persistence + cookie session auth.
 */
export async function createLocalModeServerClient(): Promise<SupabaseClient> {
  const persistence = createLocalModePersistenceClient();
  const auth = {
    async getUser() {
      const user = await getLocalAuthUserFromCookies();
      return { data: { user }, error: null };
    },
    async getSession() {
      const user = await getLocalAuthUserFromCookies();
      return { data: { session: user ? { user } : null }, error: null };
    },
  };

  return {
    ...persistence,
    auth,
  } as unknown as SupabaseClient;
}
