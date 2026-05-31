/**
 * @file load-org-employees-page.ts
 * @brief 组织 AI 员工子页：单次拉取员工列表与 Workspace 初始数据
 */
import 'server-only';

import {
  mapApiEmployeeToInitialRow,
  type EmployeesInitialPayload,
} from '@/app/(app-shell)/dashboard/employees/load-employees-initial';
import { createSupabaseServer } from '@/lib/supabase/server';
import { loadOrganizationEmployees } from '@/services/organization/load-organization-employees';

import { loadOrgSummary } from './load-org-summary';

type EmployeesWorkspacePayload = NonNullable<EmployeesInitialPayload>;

export type OrgEmployeesPageData = {
  organization: NonNullable<Awaited<ReturnType<typeof loadOrgSummary>>>;
  initialPayload: EmployeesWorkspacePayload;
};

export async function loadOrgEmployeesPageData(organizationId: string): Promise<OrgEmployeesPageData | null> {
  const organization = await loadOrgSummary(organizationId);
  if (!organization) {
    return null;
  }

  const supabase = await createSupabaseServer();
  const rows = await loadOrganizationEmployees({ supabase, organizationId });

  const initialPayload: EmployeesWorkspacePayload = {
    organizations: [{ id: organization.id, name: organization.name }],
    selectedOrganizationId: organization.id,
    employees: rows.map(mapApiEmployeeToInitialRow),
  };

  return { organization, initialPayload };
}
