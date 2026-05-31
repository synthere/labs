import { Skeleton } from '@/components/ui';

export default function DashboardLoading() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div className="space-y-2">
          <Skeleton className="h-9 w-56" />
          <Skeleton className="h-5 w-full max-w-xl" />
        </div>
        <Skeleton className="h-10 w-40 shrink-0 rounded-full" />
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Skeleton className="h-28 w-full rounded-[var(--radius-2xl)]" />
        <Skeleton className="h-28 w-full rounded-[var(--radius-2xl)]" />
        <Skeleton className="h-28 w-full rounded-[var(--radius-2xl)]" />
        <Skeleton className="h-28 w-full rounded-[var(--radius-2xl)]" />
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <Skeleton className="h-[300px] w-full rounded-[var(--radius-2xl)]" />
        <Skeleton className="h-[300px] w-full rounded-[var(--radius-2xl)]" />
      </div>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.45fr)_minmax(320px,0.9fr)]">
        <Skeleton className="min-h-[220px] w-full rounded-[var(--radius-2xl)]" />
        <Skeleton className="min-h-[220px] w-full rounded-[var(--radius-2xl)]" />
      </div>
    </div>
  );
}
