import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';

import { isPublicLocalSqlitePersistence } from '@/lib/data-provider';
import { createLocalModeBrowserClient } from '@/lib/supabase/local-mode-client.browser';
import { wrapSupabaseWithLocalPersistenceBrowser } from '@/lib/supabase/with-local-sqlite-persistence-browser';

/**
 * Browser-side Supabase client.
 * - Cloud: @supabase/ssr with PKCE cookies shared with the server for OAuth callback.
 * - Local (DATA_PROVIDER=local): SQLite via /api/local/persistence + email/password cookie auth (no Supabase network).
 *
 * For code-splitting, prefer `void import('@/lib/supabase/client')` in `useEffect` on routes that only
 * probe session after paint (see home page).
 */
function createBrowserSupabase(): SupabaseClient {
  if (isPublicLocalSqlitePersistence()) {
    return createLocalModeBrowserClient();
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  return wrapSupabaseWithLocalPersistenceBrowser(
    createBrowserClient(supabaseUrl, supabaseAnonKey),
  );
}

export const supabase: SupabaseClient = createBrowserSupabase();

export function getBrowserSupabase(): SupabaseClient {
  return supabase;
}
