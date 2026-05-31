'use client';

import { OrganizationEmployeesWorkspace } from './organization-employees-workspace';
import type { EmployeesInitialPayload } from './load-employees-initial';

type Props = {
  initialData: NonNullable<EmployeesInitialPayload>;
};

export default function EmployeesPageClient({ initialData }: Props) {
  return <OrganizationEmployeesWorkspace initialData={initialData} showEmployeesPageHeader />;
}
