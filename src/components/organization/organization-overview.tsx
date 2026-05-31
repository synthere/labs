'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase/client';
import type { OrganizationCharterSnapshot } from '@/types/organization-charter';
import type { OrganizationMetricsResponse } from '@/types/organization-metrics';
import type {
  OrgCommandAlerts,
  OrgOverviewPayload,
  OrgTodayAction,
} from '@/app/(app-shell)/dashboard/organization/[organizationId]/load-org-overview';
import { OrganizationCommandCenter } from './organization-command-center';

export interface OrganizationOverviewProps {
  organizationId: string;
  /** 服务端预取数据，传入时跳过客户端多级请求 */
  initialData?: OrgOverviewPayload;
}

type DimensionState<T> = {
  data: T | null;
  loading: boolean;
  error: boolean;
};

const EMPTY_ALERTS: OrgCommandAlerts = {
  failedTasks7d: 0,
  pendingOffers: 0,
  openGovernanceEvents: 0,
};

/** Count non-empty charter version fields to derive a completion ratio. */
function computeCharterCompletion(snapshot: OrganizationCharterSnapshot | null): {
  filled: number;
  total: number;
} {
  const FIELDS: (keyof NonNullable<OrganizationCharterSnapshot['currentVersion']>)[] = [
    'vision',
    'mission',
    'domain',
    'constraintsJson',
    'budgetPolicyJson',
    'successMetricsJson',
    'governancePolicyJson',
  ];
  const total = FIELDS.length;
  if (!snapshot?.currentVersion) return { filled: 0, total };

  const v = snapshot.currentVersion;
  let filled = 0;
  for (const key of FIELDS) {
    const val = v[key];
    if (val !== null && val !== undefined && val !== '' && !(typeof val === 'object' && Object.keys(val as object).length === 0)) {
      filled++;
    }
  }
  return { filled, total };
}

export function OrganizationOverview({ organizationId, initialData }: OrganizationOverviewProps) {
  const hasInitial = !!initialData;

  const [charter, setCharter] = useState<DimensionState<{ filled: number; total: number }>>({
    data: initialData?.charterCompletion ?? null,
    loading: !hasInitial,
    error: false,
  });
  const [execution, setExecution] = useState<DimensionState<number>>({
    data: initialData ? initialData.activeEmployeeCount : null,
    loading: !hasInitial,
    error: false,
  });
  const [governance, setGovernance] = useState<DimensionState<number>>({
    data: initialData?.governanceClosureRate ?? null,
    loading: !hasInitial,
    error: false,
  });
  const [finance, setFinance] = useState<DimensionState<number>>({
    data: initialData ? initialData.weeklyRevenue : null,
    loading: !hasInitial,
    error: false,
  });

  const alerts: OrgCommandAlerts = initialData?.alerts ?? EMPTY_ALERTS;
  const todayActions: OrgTodayAction[] = initialData?.todayActions ?? [];

  // Fallback: when no SSR payload was provided, fetch the existing health dimensions
  // client-side. New fields (alerts/todayActions) are only available with SSR data.
  useEffect(() => {
    if (hasInitial) return;

    let active = true;

    setCharter({ data: null, loading: true, error: false });
    fetch(`/api/organizations/${encodeURIComponent(organizationId)}/charter`, {
      credentials: 'same-origin',
    })
      .then(async (res) => {
        if (!active) return;
        if (!res.ok) throw new Error('charter fetch failed');
        const json = (await res.json()) as { charter?: OrganizationCharterSnapshot };
        const snapshot = json.charter ?? null;
        setCharter({ data: computeCharterCompletion(snapshot), loading: false, error: false });
      })
      .catch(() => {
        if (active) setCharter({ data: null, loading: false, error: true });
      });

    setExecution({ data: null, loading: true, error: false });
    fetch(`/api/organization-employees?organizationId=${encodeURIComponent(organizationId)}`, {
      credentials: 'same-origin',
    })
      .then(async (res) => {
        if (!active) return;
        if (!res.ok) throw new Error('employees fetch failed');
        const json = (await res.json()) as { employees?: Array<Record<string, unknown>> };
        const empList = json.employees ?? [];
        const activeCount = empList.filter((e) => e.status === 'active').length;
        setExecution({ data: activeCount, loading: false, error: false });
      })
      .catch(() => {
        if (active) {
          setExecution({ data: null, loading: false, error: true });
        }
      });

    setGovernance({ data: null, loading: true, error: false });
    fetch(`/api/organizations/metrics?orgIds=${encodeURIComponent(organizationId)}`, {
      credentials: 'same-origin',
    })
      .then(async (res) => {
        if (!active) return;
        if (!res.ok) throw new Error('metrics fetch failed');
        const json = (await res.json()) as OrganizationMetricsResponse;
        const metrics = json.metrics[0] ?? null;
        if (metrics) {
          setGovernance({ data: metrics.governanceClosureRate, loading: false, error: false });
        } else {
          setGovernance({ data: null, loading: false, error: false });
        }
      })
      .catch(() => {
        if (active) setGovernance({ data: null, loading: false, error: true });
      });

    setFinance({ data: null, loading: true, error: false });
    const oneWeekAgo = new Date();
    oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);
    void supabase
      .from('revenue_records')
      .select('amount')
      .eq('organization_id', organizationId)
      .gte('import_timestamp', oneWeekAgo.toISOString())
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          setFinance({ data: null, loading: false, error: true });
          return;
        }
        const rows = (data ?? []) as Array<{ amount: number }>;
        const total = rows.reduce((sum, r) => sum + Number(r.amount), 0);
        setFinance({ data: total, loading: false, error: false });
      });

    return () => {
      active = false;
    };
  }, [organizationId, hasInitial]);

  const charterReady = !charter.loading && !charter.error && !!charter.data;
  const executionReady = !execution.loading && !execution.error && execution.data !== null;
  const governanceReady = !governance.loading && !governance.error && governance.data !== null;
  const financeReady = !finance.loading && !finance.error && finance.data !== null;

  return (
    <div className="space-y-6">
      <OrganizationCommandCenter
        organizationId={organizationId}
        alerts={alerts}
        todayActions={todayActions}
        charterCompletion={charterReady ? charter.data : null}
        activeEmployeeCount={executionReady ? (execution.data ?? 0) : 0}
        governanceClosureRate={governanceReady ? governance.data : null}
        weeklyRevenue={financeReady ? (finance.data ?? 0) : 0}
      />
    </div>
  );
}
