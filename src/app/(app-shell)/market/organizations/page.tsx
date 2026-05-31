import { redirect } from 'next/navigation';

export default function LegacyMarketOrganizationsPage() {
  redirect('/dashboard/organization/staffing');
}
