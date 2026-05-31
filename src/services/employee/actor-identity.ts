import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Resolve actor employee id from authenticated user id.
 * Preferred mapping is ai_employees.user_id. Backward compatibility fallback:
 * ai_employees.id == userId, then unique_identifier == userId.
 */
export async function resolveActorEmployeeId(
  supabase: SupabaseClient,
  userId: string,
): Promise<string | null> {
  if (!userId || userId.trim() === '') {
    return null;
  }

  const trySelect = async (column: 'user_id' | 'id' | 'unique_identifier') => {
    const { data, error } = await supabase
      .from('ai_employees')
      .select('id')
      .eq(column, userId)
      .limit(1)
      .maybeSingle();
    if (error || !data) {
      return null;
    }
    return data.id as string;
  };

  const byUserId = await trySelect('user_id');
  if (byUserId) {
    return byUserId;
  }

  const byId = await trySelect('id');
  if (byId) {
    return byId;
  }

  return trySelect('unique_identifier');
}
