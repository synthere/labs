import { redirect } from 'next/navigation';

export default function LegacyCapabilityOrganizationsPage() {
  redirect('/dashboard/organization/staffing');
}

