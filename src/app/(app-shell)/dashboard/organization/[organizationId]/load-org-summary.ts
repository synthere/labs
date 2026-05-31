/**
 * @file load-org-summary.ts
 * @brief 服务端预取组织摘要，供各 [organizationId] 下的 page 使用
 */
import 'server-only';

import { createSupabaseServer } from '@/lib/supabase/server';

export type OrgSummary = {
  id: string;
  name: string;
  status: string;
  createdAt: string;
  ethicalBoundaries: string;
};

export async function loadOrgSummary(organizationId: string): Promise<OrgSummary | null> {
  const supabase = await createSupabaseServer();
  const { data } = await supabase
    .from('organizations')
    .select('id, name, status, created_at, ethical_boundaries')
    .eq('id', organizationId)
    .maybeSingle();

  if (!data) {
    return null;
  }

  const row = data as Record<string, unknown>;
  return {
    id: String(row.id ?? organizationId),
    name: String(row.name ?? ''),
    status: String(row.status ?? 'active'),
    createdAt: String(row.created_at ?? ''),
    ethicalBoundaries: String(row.ethical_boundaries ?? ''),
  };
}
