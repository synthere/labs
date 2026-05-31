import { OrganizationDetailShell } from '@/components/dashboard/organization-detail-shell';
import { OrganizationOverview } from '@/components/organization/organization-overview';
import { loadOrgOverview } from './load-org-overview';
import { loadOrgSummary } from './load-org-summary';

export default async function OrganizationDetailIndexPage({
  params,
}: {
  params: Promise<{ organizationId: string }>;
}) {
  const { organizationId } = await params;
  const [initialData, summary] = await Promise.all([
    loadOrgOverview(organizationId),
    loadOrgSummary(organizationId).catch(() => null),
  ]);

  return (
    <OrganizationDetailShell
      organizationId={organizationId}
      section="overview"
      organization={summary ?? undefined}
    >
      <OrganizationOverview organizationId={organizationId} initialData={initialData} />
    </OrganizationDetailShell>
  );
}
