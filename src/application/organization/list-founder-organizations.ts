import type { SupabaseClient } from '@supabase/supabase-js';

import type { FounderOrganizationRow } from '@/application/organization/founder-organization-row';

function mapRow(o: Record<string, unknown>): FounderOrganizationRow {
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

export async function listFounderOrganizationsUseCase(input: {
  supabase: SupabaseClient;
  founderId: string;
}): Promise<FounderOrganizationRow[]> {
  const founderId = input.founderId.trim();
  if (!founderId) {
    throw new Error('Validation failed: founderId is required');
  }

  const { data: orgData, error } = await input.supabase
    .from('organizations')
    .select('id, name, status, content_focus, style_guidelines, ethical_boundaries, created_at')
    .eq('founder_id', founderId)
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return (orgData ?? []).map((o) => mapRow(o as Record<string, unknown>));
}
