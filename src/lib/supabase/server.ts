import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

import { isLocalSqlitePersistence } from '@/lib/data-provider';
import { createLocalModeServerClient } from '@/lib/supabase/local-mode-client.server';
import { wrapSupabaseWithLocalPersistence } from '@/lib/supabase/with-local-sqlite-persistence';

/**
 * Server-side Supabase client with user session context.
 * - Cloud: cookie-based Supabase Auth + optional SQLite persistence proxy.
 * - Local: SQLite persistence + signed local session cookie (no Supabase).
 */
export async function createSupabaseServer() {
  if (isLocalSqlitePersistence()) {
    return createLocalModeServerClient();
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  const cookieStore = await cookies();
  const client = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (cookiesToSet) => {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // setAll can throw in Server Components where cookies are read-only.
        }
      },
    },
  });
  return wrapSupabaseWithLocalPersistence(client);
}
