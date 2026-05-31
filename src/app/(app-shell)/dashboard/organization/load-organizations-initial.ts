/**
 * @file load-organizations-initial.ts
 * @brief Server Component 预取组织列表与 metrics 摘要（消除客户端 getUser + 组织 + metrics 三级瀑布）
 */

import 'server-only';

import { loadFounderContext } from '@/lib/app-shell/load-founder-context';
import { mapRowToOrganizationMetricsSnapshot } from '@/lib/organization-metrics/map-snapshot-row';
import { countUniqueStaffingEmployees } from '@/services/recruitment/count-unique-staffing-employees';
import type { OrganizationDashboardMetrics } from '@/types/organization-metrics';


export type OrgInitialRow = {
  id: string;
  name: string;
  status: string;
  createdAt: string;
};

export type OrganizationsInitialPayload = {
  organizations: OrgInitialRow[];
  /** orgId -> metrics，可能为 null（尚无快照） */
  orgMetrics: Record<string, OrganizationDashboardMetrics | null>;
  /** founder 旗下组织在 Autonomous Staffing 中的活跃员工数量（去重） */
  autonomousStaffingEmployeeCount: number;
} | null;


export async function loadOrganizationsInitial(): Promise<OrganizationsInitialPayload> {
  const { supabase, userId, organizations: founderOrganizations } = await loadFounderContext({
    includeOrganizations: true,
  });
  if (!userId) {
    return null;
  }

  const organizations: OrgInitialRow[] = founderOrganizations.map((organization) => ({
    id: organization.id,
    name: organization.name,
    status: organization.status,
    createdAt: organization.createdAt,
  }));

  if (organizations.length === 0) {
    return { organizations: [], orgMetrics: {}, autonomousStaffingEmployeeCount: 0 };
  }

  const orgIds = organizations.map((organization) => organization.id);
  const [{ data: snapshotRows }, { data: staffingRows }] = await Promise.all([
    supabase
      .from('organization_metrics_snapshots')
      .select('*')
      .in('organization_id', orgIds),
    supabase
      .from('staffing_contracts')
      .select('ai_employee_id')
      .in('organization_id', orgIds)
      .eq('contract_status', 'active'),


  ]);


  const orgMetrics: Record<string, OrganizationDashboardMetrics | null> = {};
  for (const row of snapshotRows ?? []) {
    try {
      const parsed = mapRowToOrganizationMetricsSnapshot(row as Record<string, unknown>);
      orgMetrics[parsed.metrics.orgId] = parsed.metrics;
    } catch {
      // ignore parse errors for individual rows
    }
  }

  const autonomousStaffingEmployeeCount = countUniqueStaffingEmployees(
    (staffingRows ?? []) as Array<{ ai_employee_id: string | null }>,
  );


  return { organizations, orgMetrics, autonomousStaffingEmployeeCount };
}

