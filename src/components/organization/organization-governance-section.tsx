'use client';

import { OrganizationGovernancePanel } from '@/components/organization/organization-governance-panel';

type Props = {
  organizationId: string;
};

export function OrganizationGovernanceSection({ organizationId }: Props) {
  return <OrganizationGovernancePanel organizationId={organizationId} />;
}
