import type { SupabaseClient } from '@supabase/supabase-js';

export type OrganizationSettingsFields = {
  ethicalBoundaries: string;
};

export async function updateOrganizationSettingsUseCase(input: {
  supabase: SupabaseClient;
  organizationId: string;
  settings: OrganizationSettingsFields;
}): Promise<void> {
  const organizationId = input.organizationId.trim();
  if (!organizationId) {
    throw new Error('Validation failed: organizationId is required');
  }

  const { error } = await input.supabase
    .from('organizations')
    .update({
      ethical_boundaries: input.settings.ethicalBoundaries,
    })
    .eq('id', organizationId);

  if (error) {
    throw new Error(error.message);
  }
}
