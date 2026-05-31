import { Skeleton } from '@/components/ui';
import EmployeesPageClient from './employees-page-client';
import { loadEmployeesInitial } from './load-employees-initial';

export default async function EmployeesPage() {
  const initialData = await loadEmployeesInitial();

  if (initialData === null) {
    return (
      <div className="space-y-4 py-2" aria-busy="true" aria-label="Loading">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-12 w-full max-w-md" />
        <Skeleton className="min-h-[280px] w-full" />
      </div>
    );
  }

  return <EmployeesPageClient initialData={initialData} />;
}
