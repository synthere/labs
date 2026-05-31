import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';

import { readStoredCapabilityDescriptors } from '@/constants/capability-tags';

export type OrganizationEmployeeApiRow = {
  id: string;
  unique_identifier: string;
  organization_id: string;
  status: string;
  source_type: string;
  capability_tags: string[];
  capability_descriptors: string[];
  model_config: Record<string, unknown> | null;
  created_at: string;
  roles: { name: string } | null;
};

function sanitizeModelConfig(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }

  const cfg = { ...(raw as Record<string, unknown>) };
  const hasApiKey = typeof cfg.apiKey === 'string' && cfg.apiKey.trim() !== '';
  delete cfg.apiKey;
  return { ...cfg, hasApiKey };
}

export async function loadOrganizationEmployees(input: {
  supabase: SupabaseClient;
  organizationId: string;
  limit?: number;
}): Promise<OrganizationEmployeeApiRow[]> {
  const organizationId = input.organizationId.trim();
  if (!organizationId) {
    return [];
  }

  const requestedLimit = Number.isFinite(input.limit) ? Math.floor(input.limit ?? 0) : 0;
  const safeLimit = requestedLimit > 0 ? Math.min(requestedLimit, 500) : null;

  let query = input.supabase
    .from('ai_employees')
    .select(
      'id, unique_identifier, organization_id, status, source_type, capability_tags, capability_descriptors, model_config, created_at',
    )
    .eq('organization_id', organizationId)
    .order('created_at', { ascending: false });
  if (safeLimit !== null) {
    query = query.limit(safeLimit);
  }

  const { data, error } = await query;

  if (error) {
    throw new Error(error.message);
  }

  const rows = (data ?? []) as Record<string, unknown>[];

  return rows.map((row) => {
    return {
      ...row,
      id: String(row.id ?? ''),
      unique_identifier: String(row.unique_identifier ?? ''),
      organization_id: String(row.organization_id ?? ''),
      status: String(row.status ?? ''),
      source_type: String(row.source_type ?? ''),
      capability_tags: Array.isArray(row.capability_tags) ? (row.capability_tags as string[]) : [],
      capability_descriptors: readStoredCapabilityDescriptors(row.capability_descriptors),
      model_config: sanitizeModelConfig(row.model_config),
      created_at: String(row.created_at ?? ''),
      roles: null,
    } as OrganizationEmployeeApiRow;
  });
}
