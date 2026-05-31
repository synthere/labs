import { OrganizationDetailShell } from '@/components/dashboard/organization-detail-shell';
import { OrganizationFinanceSection } from '@/components/organization/organization-finance-section';
import { loadOrgSummary } from '../load-org-summary';

export default async function OrganizationFinancePage({
  params,
}: {
  params: Promise<{ organizationId: string }>;
}) {
  const { organizationId } = await params;
  const organization = await loadOrgSummary(organizationId);

  return (
    <OrganizationDetailShell
      organizationId={organizationId}
      section="finance"
      organization={organization ?? undefined}
    >
      <OrganizationFinanceSection organizationId={organizationId} />
    </OrganizationDetailShell>
  );
}
