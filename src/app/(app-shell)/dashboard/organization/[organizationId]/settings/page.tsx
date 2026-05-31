import { OrganizationDetailShell } from '@/components/dashboard/organization-detail-shell';
import { OrganizationSettingsSection } from '@/components/organization/organization-settings-section';
import { loadOrgSummary } from '../load-org-summary';

export default async function OrganizationSettingsPage({
  params,
}: {
  params: Promise<{ organizationId: string }>;
}) {
  const { organizationId } = await params;
  const organization = await loadOrgSummary(organizationId);

  return (
    <OrganizationDetailShell
      organizationId={organizationId}
      section="settings"
      organization={organization ?? undefined}
    >
      <OrganizationSettingsSection organizationId={organizationId} />
    </OrganizationDetailShell>
  );
}
