/**
 * @file dashboard/organization/page.tsx
 * @brief Server Component：预取组织列表与 metrics 快照，消除客户端三级瀑布
 */
import { Skeleton } from '@/components/ui';
import { loadOrganizationsInitial } from './load-organizations-initial';
import OrganizationPageClient from './organization-page-client';

export default async function OrganizationPage() {
  const initialData = await loadOrganizationsInitial();

  if (initialData === null) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-60" />
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-20 w-full" />
      </div>
    );
  }

  return (
    <OrganizationPageClient
      organizations={initialData.organizations}
      orgMetrics={initialData.orgMetrics}
      autonomousStaffingEmployeeCount={initialData.autonomousStaffingEmployeeCount}
    />
  );
}
