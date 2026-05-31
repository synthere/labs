import { redirect } from 'next/navigation';

export default function SettingsPage() {
  redirect('/capability-market/employees?tab=my-agent');
}
