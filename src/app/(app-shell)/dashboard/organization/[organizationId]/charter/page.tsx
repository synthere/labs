import { OrganizationDetailShell } from '@/components/dashboard/organization-detail-shell';
import { OrganizationCharterSection } from '@/components/organization/organization-charter-section';
import { loadOrgSummary } from '../load-org-summary';

export default async function OrganizationCharterPage({
  params,
}: {
  params: Promise<{ organizationId: string }>;
}) {
  const { organizationId } = await params;
  const organization = await loadOrgSummary(organizationId);

  return (
    <OrganizationDetailShell
      organizationId={organizationId}
      section="charter"
      organization={organization ?? undefined}
    >
      <OrganizationCharterSection
        organizationId={organizationId}
        fallbackGovernanceNotes={organization?.ethicalBoundaries}
      />
    </OrganizationDetailShell>
  );
}
