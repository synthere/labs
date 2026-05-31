import dynamic from 'next/dynamic';

import { Card, Skeleton } from '@/components/ui';

const OrganizationOnboardingWizard = dynamic(
  () =>
    import('@/components/organization/organization-onboarding-wizard').then(
      (module) => module.OrganizationOnboardingWizard,
    ),
  {
    loading: () => (
      <div className="space-y-6">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-16 w-full" />
        <Card padding="lg">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="mt-4 h-10 w-full" />
          <Skeleton className="mt-3 h-10 w-40" />
        </Card>
      </div>
    ),
  },
);

export default function DashboardOnboardingPage() {
  return <OrganizationOnboardingWizard />;
}
