import { Suspense } from 'react';
import { EmployeeMarketHubClient } from '@/app/(app-shell)/market/employees/employee-market-hub-client';
import { loadMarketEmployeesInitial } from '@/app/(app-shell)/market/employees/load-market-employees-initial';
import { loadMyAgentInitial } from '@/app/(app-shell)/my-agent/load-my-agent-initial';

export default async function CapabilityMarketEmployeesPage() {
  const [marketInitial, myAgentInitial] = await Promise.all([
    loadMarketEmployeesInitial(),
    loadMyAgentInitial(),
  ]);
  return (
    <Suspense fallback={<div className="p-6 text-sm text-nb-text-muted">Loading…</div>}>
      <EmployeeMarketHubClient marketInitial={marketInitial} myAgentInitial={myAgentInitial} />
    </Suspense>
  );
}



