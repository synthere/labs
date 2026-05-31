import type { SupabaseClient } from '@supabase/supabase-js';

export type MetricsAllowedOrganization = {
  id: string;
  founder_id: string;
  status: 'active' | 'inactive';
};

export async function resolveAllowedOrganizationsForMetrics(
  supabase: SupabaseClient,
  userId: string,
  requestedOrgIds: string[],
): Promise<
  | { ok: true; allowedOrganizations: MetricsAllowedOrganization[] }
  | { ok: false; status: 403 | 500; message: string }
> {
  let orgQuery = supabase.from('organizations').select('id, founder_id, status');

  if (requestedOrgIds.length > 0) {
    orgQuery = orgQuery.in('id', requestedOrgIds);
  } else {
    orgQuery = orgQuery.eq('founder_id', userId);
  }

  const { data: orgRows, error: orgError } = await orgQuery;

  if (orgError) {
    return { ok: false, status: 500, message: orgError.message };
  }

  const organizations = (orgRows ?? []) as MetricsAllowedOrganization[];

  const allowedOrganizations = organizations.filter(
    (org) => org.founder_id === userId || org.status === 'active',
  );

  if (requestedOrgIds.length > 0 && allowedOrganizations.length !== requestedOrgIds.length) {
    return {
      ok: false,
      status: 403,
      message: 'Some organizations were not found or access is denied',
    };
  }

  return { ok: true, allowedOrganizations };
}
