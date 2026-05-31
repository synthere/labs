import type { User } from '@supabase/supabase-js';

export type LocalAuthUserRecord = {
  id: string;
  email: string;
  created_at: string;
};

export function toSupabaseAuthUser(record: LocalAuthUserRecord): User {
  return {
    id: record.id,
    email: record.email,
    created_at: record.created_at,
    app_metadata: {},
    user_metadata: {},
    aud: 'authenticated',
    role: 'authenticated',
  } as User;
}
