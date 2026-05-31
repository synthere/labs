/**
 * @file service-role.ts
 * @brief Optional Supabase client with service_role key (bypass RLS). Used for trusted server paths
 *        such as apply_user_credit_purchase after payment verification or dev-only flows on hosted DB.
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { isLocalSqlitePersistence } from '@/lib/data-provider';
import { createLocalModePersistenceClient } from '@/lib/supabase/local-mode-persistence-client';

export function createSupabaseServiceRoleClient(): SupabaseClient | null {
  if (isLocalSqlitePersistence()) {
    return createLocalModePersistenceClient();
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url?.trim() || !key?.trim()) {
    return null;
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
