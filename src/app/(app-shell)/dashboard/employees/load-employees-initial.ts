import 'server-only';

import { loadFounderContext } from '@/lib/app-shell/load-founder-context';
import {
  loadOrganizationEmployees,
  type OrganizationEmployeeApiRow,
} from '@/services/organization/load-organization-employees';

export type EmployeesOrgOption = {
  id: string;
  name: string;
};

export type EmployeesInitialEmployeeRow = {
  id: string;
  unique_identifier: string;
  role_name: string;
  status: string;
  source_type: string;
  capability_tags: string[];
  capability_descriptors: string[];
  model_config: Record<string, unknown> | null;
  created_at: string;
};

export type EmployeesInitialPayload = {
  organizations: EmployeesOrgOption[];
  selectedOrganizationId: string | null;
  employees: EmployeesInitialEmployeeRow[];
} | null;

export function mapApiEmployeeToInitialRow(employee: OrganizationEmployeeApiRow): EmployeesInitialEmployeeRow {
  return {
    id: employee.id,
    unique_identifier: employee.unique_identifier,
    role_name: employee.roles?.name ?? '',
    status: employee.status,
    source_type: employee.source_type,
    capability_tags: employee.capability_tags,
    capability_descriptors: employee.capability_descriptors,
    model_config: employee.model_config,
    created_at: employee.created_at,
  };
}

export async function loadEmployeesInitial(): Promise<EmployeesInitialPayload> {
  const { supabase, userId, organizations: founderOrganizations } = await loadFounderContext({
    includeOrganizations: true,
  });
  if (!userId) {
    return null;
  }

  const organizations: EmployeesOrgOption[] = founderOrganizations.map((organization) => ({
    id: organization.id,
    name: organization.name,
  }));

  const selectedOrganizationId = organizations[0]?.id ?? null;
  const employees = selectedOrganizationId
    ? (await loadOrganizationEmployees({
        supabase,
        organizationId: selectedOrganizationId,
        limit: 120,
      })).map(
        mapApiEmployeeToInitialRow,
      )
    : [];

  return {
    organizations,
    selectedOrganizationId,
    employees,
  };
}
