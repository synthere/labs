import { notFound } from 'next/navigation';
import { OrganizationEmployeesWorkspace } from '@/app/(app-shell)/dashboard/employees/organization-employees-workspace';
import { OrganizationDetailShell } from '@/components/dashboard/organization-detail-shell';

import { loadOrgEmployeesPageData } from '../load-org-employees-page';

export default async function OrganizationEmployeesPage({
  params,
}: {
  params: Promise<{ organizationId: string }>;
}) {
  const { organizationId } = await params;
  const data = await loadOrgEmployeesPageData(organizationId);
  if (!data) {
    notFound();
  }

  return (
    <OrganizationDetailShell
      organizationId={organizationId}
      section="employees"
      organization={{
        id: data.organization.id,
        name: data.organization.name,
        status: data.organization.status,
        createdAt: data.organization.createdAt,
      }}
    >
      <OrganizationEmployeesWorkspace initialData={data.initialPayload} showEmployeesPageHeader={false} />
    </OrganizationDetailShell>
  );
}
