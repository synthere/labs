import { OrganizationDetailShell } from '@/components/dashboard/organization-detail-shell';
import { OrganizationGovernanceSection } from '@/components/organization/organization-governance-section';
import { loadOrgSummary } from '../load-org-summary';

export default async function OrganizationGovernancePage({
  params,
}: {
  params: Promise<{ organizationId: string }>;
}) {
  const { organizationId } = await params;
  const organization = await loadOrgSummary(organizationId);

  return (
    <OrganizationDetailShell
      organizationId={organizationId}
      section="governance"
      organization={organization ?? undefined}
    >
      <OrganizationGovernanceSection organizationId={organizationId} />
    </OrganizationDetailShell>
  );
}
