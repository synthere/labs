import { OrganizationDetailShell } from '@/components/dashboard/organization-detail-shell';
import { OrganizationExecutionSection } from '@/components/organization/organization-execution-section';
import { loadOrgSummary } from '../load-org-summary';

export default async function OrganizationExecutionPage({
  params,
}: {
  params: Promise<{ organizationId: string }>;
}) {
  const { organizationId } = await params;
  const organization = await loadOrgSummary(organizationId);

  return (
    <OrganizationDetailShell
      organizationId={organizationId}
      section="execution"
      organization={organization ?? undefined}
    >
      <OrganizationExecutionSection organizationId={organizationId} />
    </OrganizationDetailShell>
  );
}
