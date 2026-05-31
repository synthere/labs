import { redirect } from 'next/navigation';

export default function MyAgentPage() {
  redirect('/capability-market/employees?tab=my-agent');
}
