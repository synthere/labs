import type { SupabaseClient } from '@supabase/supabase-js';

export async function deleteOrganizationUseCase(input: {
  supabase: SupabaseClient;
  organizationId: string;
  founderId: string;
}): Promise<void> {
  const organizationId = input.organizationId.trim();
  const founderId = input.founderId.trim();

  if (!organizationId) {
    throw new Error('Validation failed: organizationId is required');
  }
  if (!founderId) {
    throw new Error('Validation failed: founderId is required');
  }

  const { error, count } = await input.supabase
    .from('organizations')
    .delete({ count: 'exact' })
    .eq('id', organizationId)
    .eq('founder_id', founderId);

  if (error) {
    throw new Error(error.message);
  }
  if ((count ?? 0) === 0) {
    throw new Error('Organization not found or access denied');
  }
}
