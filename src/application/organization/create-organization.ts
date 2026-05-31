import type { SupabaseClient } from '@supabase/supabase-js';

import type { FounderOrganizationRow } from '@/application/organization/founder-organization-row';

export async function createOrganizationUseCase(input: {
  supabase: SupabaseClient;
  founderId: string;
  name: string;
  startupCredits?: number;
}): Promise<FounderOrganizationRow> {
  const founderId = input.founderId.trim();
  const name = input.name.trim();
  const startupCredits = input.startupCredits ?? 0;
  if (!founderId) {
    throw new Error('Validation failed: founderId is required');
  }
  if (!name) {
    throw new Error('Validation failed: name is required');
  }
  if (!Number.isFinite(startupCredits) || startupCredits < 0) {
    throw new Error('Validation failed: startupCredits must be a non-negative number');
  }

  const { data, error } = await input.supabase
    .from('organizations')
    .insert({
      name,
      founder_id: founderId,
    })
    .select('id, name, status, content_focus, style_guidelines, ethical_boundaries, created_at')
    .single();

  if (error) {
    throw new Error(error.message);
  }
  if (!data) {
    throw new Error('Failed to create organization');
  }

  const o = data as Record<string, unknown>;
  return {
    id: o.id as string,
    name: o.name as string,
    status: (o.status as string) ?? 'active',
    contentFocus: (o.content_focus as string) ?? '',
    styleGuidelines: (o.style_guidelines as string) ?? '',
    ethicalBoundaries: (o.ethical_boundaries as string) ?? '',
    createdAt: o.created_at as string,
  };
}
