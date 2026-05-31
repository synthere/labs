import { Skeleton } from '@/components/ui';
import { OrganizationDetailShell } from '@/components/dashboard/organization-detail-shell';
import { OrganizationWorkspaceShell } from '@/components/dashboard/organization-workspace-shell';
import RecruitmentPageClient from '@/app/(app-shell)/dashboard/recruitment/recruitment-page-client';
import { loadRecruitmentInitial } from '@/app/(app-shell)/dashboard/recruitment/load-recruitment-initial';
import { loadOrgSummary } from '../[organizationId]/load-org-summary';

export default async function OrganizationStaffingPage({
  searchParams,
}: {
  searchParams: Promise<{ organizationId?: string }>;
}) {
  const initialData = await loadRecruitmentInitial();

  if (initialData === null) {
    return (
      <div className="space-y-4 py-2" aria-busy="true" aria-label="Loading">
        <Skeleton className="h-10 w-80" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="min-h-[320px] w-full" />
      </div>
    );
  }

  const query = await searchParams;
  const organizationId =
    query.organizationId ??
    initialData.selectedOrganizationId ??
    initialData.organizations[0]?.id ??
    null;

  if (!organizationId) {
    return (
      <OrganizationWorkspaceShell>
        <RecruitmentPageClient initialData={initialData} embeddedInOrganizationWorkspace />
      </OrganizationWorkspaceShell>
    );
  }

  const organization = await loadOrgSummary(organizationId);

  return (
    <OrganizationDetailShell
      organizationId={organizationId}
      section="staffing"
      organization={organization ?? undefined}
    >
      <RecruitmentPageClient initialData={initialData} embeddedInOrganizationWorkspace />
    </OrganizationDetailShell>
  );
}
