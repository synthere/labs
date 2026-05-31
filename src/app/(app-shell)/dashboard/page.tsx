/**
 * @file dashboard/page.tsx
 * @brief Server Component：预取首屏数据，传入客户端组件渲染
 */
import { Skeleton } from '@/components/ui';
import { loadDashboardInitial } from './load-dashboard-initial';
import DashboardPageClient from './dashboard-page-client';

export default async function DashboardPage() {
  const initialData = await loadDashboardInitial();

  if (initialData === null) {
    // 未登录，layout 层应处理重定向，此处给一个轻量骨架
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-56" />
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      </div>
    );
  }

  return <DashboardPageClient initialData={initialData} />;
}
