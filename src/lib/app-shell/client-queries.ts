import { listFounderOrganizationsUseCase } from '@/application/organization/list-founder-organizations';
import {
  emptyOrganizationDashboardMetrics,
  mapRowToOrganizationMetricsSnapshot,
  ORG_METRICS_STALE_AFTER_MS,
  snapshotRowAgeMs,
} from '@/lib/organization-metrics/map-snapshot-row';
import { supabase } from '@/lib/supabase/client';
import type { OrganizationDashboardMetrics, OrganizationMetricsResponse } from '@/types/organization-metrics';

export type FounderOrganizationSummary = {
  id: string;
  name: string;
  status: string;
  ethicalBoundaries: string;
  createdAt: string;
};

export type DashboardStats = {
  employeeCount: number;
  activeWorkflows: number;
  completedContent: number;
  weeklyRevenue: number;
};

export type DashboardRecentWorkflow = {
  id: string;
  workflow_type: string;
  current_state: string;
  created_at: string;
};

export type DashboardRecentRevenue = {
  id: string;
  amount: number;
  source_description: string;
  import_timestamp: string;
};

export type DashboardWorkflowStatusBucket = {
  state: string;
  count: number;
};

export type DashboardOverviewData = {
  orgName: string;
  stats: DashboardStats;
  recentWorkflows: DashboardRecentWorkflow[];
  workflowStatusCounts: DashboardWorkflowStatusBucket[];
  recentRevenues: DashboardRecentRevenue[];
  orgMetrics: OrganizationDashboardMetrics | null;
};

export type WorkflowDashboardData = {
  workflows: DashboardRecentWorkflow[];
  jobs: Array<{
    id: string;
    execution_task_id: string;
    status: 'queued' | 'running' | 'succeeded' | 'failed';
    queued_at: string;
    updated_at: string;
    last_error: string | null;
  }>;
};

export type FinanceDashboardData = {
  revenues: Array<{
    id: string;
    amount: number;
    source_description: string;
    import_timestamp: string;
  }>;
  contracts: Array<{
    id: string;
    stakeholder_type: string;
    stakeholder_ref_id: string | null;
    created_at: string;
  }>;
};

export type DirectivesDashboardData = {
  directives: Array<{
    id: string;
    content: string;
    created_at: string;
  }>;
};

export type MarketOrganizationRow = {
  id: string;
  name: string;
  status: 'active' | 'inactive';
  created_at: string;
};

function nowMs(): number {
  return (typeof performance !== 'undefined') && (typeof performance.now === 'function')
    ? performance.now()
    : Date.now();
}

function shouldLogPerf(): boolean {
  return (process.env.NODE_ENV !== 'production') || (process.env.NEXT_PUBLIC_PERF_LOG === '1');
}

async function timedFanoutBranch<T>(
  strLabel: string,
  pending: PromiseLike<T>,
  objFanoutTimings: Record<string, number>,
): Promise<T> {
  const t0 = nowMs();
  try {
    return await pending;
  } finally {
    if (shouldLogPerf()) {
      objFanoutTimings[strLabel] = Number((nowMs() - t0).toFixed(1));
    }
  }
}

export async function FetchFounderOrganizations(strUserId: string): Promise<FounderOrganizationSummary[]> {
  const rows = await listFounderOrganizationsUseCase({
    supabase,
    founderId: strUserId,
  });

  return rows.map((org) => ({
    id: org.id,
    name: org.name,
    status: org.status,
    ethicalBoundaries: org.ethicalBoundaries,
    createdAt: org.createdAt,
  }));
}

export async function FetchOrganizationMetrics(
  aOrgIds: string[],
): Promise<OrganizationMetricsResponse> {
  if (0 === aOrgIds.length) {
    return { metrics: [], snapshotUpdatedAtByOrgId: {} };
  }

  const response = await fetch(
    `/api/organizations/metrics?orgIds=${encodeURIComponent(aOrgIds.join(','))}`,
    { credentials: 'same-origin' },
  );

  if (!response.ok) {
    throw new Error(response.statusText);
  }

  return response.json() as Promise<OrganizationMetricsResponse>;
}

export async function FetchMarketOrganizations(): Promise<MarketOrganizationRow[]> {
  const t0 = nowMs();
  const { data, error } = await supabase
    .from('organizations')
    .select('id, name, status, created_at')
    .eq('status', 'active')
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  if (shouldLogPerf()) {
    console.info('[perf][page][market][organizations]', {
      totalMs: Number((nowMs() - t0).toFixed(1)),
      rowCount: data?.length ?? 0,
    });
  }

  return (data ?? []) as MarketOrganizationRow[];
}

export async function FetchDashboardOverview(strOrgId: string): Promise<DashboardOverviewData> {
  const totalStart = nowMs();
  const oneWeekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const objFanoutTimings: Record<string, number> = {};
  const dataFanoutStart = nowMs();

  const [{ data: orgList }, empRes, wfRes, wfRecentRes, revRes, revRecentRes, metricsRes] = await Promise.all([
    timedFanoutBranch(
      'orgName',
      supabase
        .from('organizations')
        .select('name')
        .eq('id', strOrgId)
        .limit(1),
      objFanoutTimings,
    ),
    timedFanoutBranch(
      'empHead',
      supabase
        .from('ai_employees')
        .select('id', { count: 'exact', head: true })
        .eq('organization_id', strOrgId),
      objFanoutTimings,
    ),
    timedFanoutBranch(
      'wfWeek',
      supabase
        .from('execution_tasks')
        .select('id, status, orchestration_graphs!inner(organization_id)')
        .eq('orchestration_graphs.organization_id', strOrgId)
        .gte('created_at', oneWeekAgo),
      objFanoutTimings,
    ),
    timedFanoutBranch(
      'wfRecent',
      supabase
        .from('execution_tasks')
        .select('id, executor_kind, status, created_at, orchestration_graphs!inner(organization_id)')
        .eq('orchestration_graphs.organization_id', strOrgId)
        .gte('created_at', oneWeekAgo)
        .order('created_at', { ascending: false })
        .limit(5),
      objFanoutTimings,
    ),
    timedFanoutBranch(
      'revWeek',
      supabase
        .from('revenue_records')
        .select('amount')
        .eq('organization_id', strOrgId)
        .gte('import_timestamp', oneWeekAgo),
      objFanoutTimings,
    ),
    timedFanoutBranch(
      'revRecent',
      supabase
        .from('revenue_records')
        .select('id, amount, source_description, import_timestamp')
        .eq('organization_id', strOrgId)
        .order('import_timestamp', { ascending: false })
        .limit(5),
      objFanoutTimings,
    ),
    timedFanoutBranch(
      'metricsFetch',
      supabase
        .from('organization_metrics_snapshots')
        .select('*')
        .eq('organization_id', strOrgId)
        .maybeSingle(),
      objFanoutTimings,
    ),
  ]);

  const dataFanoutMs = nowMs() - dataFanoutStart;
  const workflows = (wfRes.data ?? []) as Record<string, unknown>[];
  const completed = workflows.filter(
    (workflow) =>
      (workflow.status === 'completed'),
  ).length;
  const active = workflows.filter(
    (workflow) =>
      (workflow.status !== 'completed') &&
      (workflow.status !== 'cancelled'),
  ).length;
  const statusTally = new Map<string, number>();
  for (const row of workflows) {
    const state = String(row.status ?? '').trim();
    if (state.length === 0) {
      continue;
    }
    statusTally.set(state, (statusTally.get(state) ?? 0) + 1);
  }
  const workflowStatusCounts: DashboardWorkflowStatusBucket[] = [...statusTally.entries()]
    .map(([state, count]) => ({ state, count }))
    .sort((a, b) => b.count - a.count);
  const revTotal = ((revRes.data ?? []) as Record<string, unknown>[]).reduce(
    (sum, row) => sum + Number(row.amount),
    0,
  );

  let orgMetrics: OrganizationDashboardMetrics | null = null;
  const snapshotRes = metricsRes as {
    data: Record<string, unknown> | null;
    error: { message: string } | null;
  };

  if (snapshotRes.error) {
    orgMetrics = null;
  } else if (!snapshotRes.data) {
    orgMetrics = emptyOrganizationDashboardMetrics(strOrgId);
    void fetch('/api/organizations/metrics/queue-refresh', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orgIds: [strOrgId] }),
    });
  } else {
    const snapshot = mapRowToOrganizationMetricsSnapshot(snapshotRes.data);
    orgMetrics = snapshot.metrics;
    const ageMs = snapshotRowAgeMs(snapshot.updatedAt);
    if (!Number.isFinite(ageMs) || (ageMs > ORG_METRICS_STALE_AFTER_MS)) {
      void fetch('/api/organizations/metrics/queue-refresh', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orgIds: [strOrgId] }),
      });
    }
  }

  if (shouldLogPerf()) {
    const branchValues = Object.values(objFanoutTimings);
    const fanoutMaxMs =
      branchValues.length > 0 ? Number(Math.max(...branchValues).toFixed(1)) : 0;
    console.info('[perf][page][dashboard][fanout]', {
      orgNameMs: objFanoutTimings.orgName,
      empHeadMs: objFanoutTimings.empHead,
      wfWeekMs: objFanoutTimings.wfWeek,
      wfRecentMs: objFanoutTimings.wfRecent,
      revWeekMs: objFanoutTimings.revWeek,
      revRecentMs: objFanoutTimings.revRecent,
      metricsFetchMs: objFanoutTimings.metricsFetch,
      dataFanoutMs: Number(dataFanoutMs.toFixed(1)),
      fanoutMaxMs,
    });
    console.info('[perf][page][dashboard]', {
      dataFanoutMs: Number(dataFanoutMs.toFixed(1)),
      totalMs: Number((nowMs() - totalStart).toFixed(1)),
    });
  }

  return {
    orgName: ((orgList?.[0] as { name?: string } | undefined)?.name ?? ''),
    stats: {
      employeeCount: empRes.count ?? 0,
      activeWorkflows: active,
      completedContent: completed,
      weeklyRevenue: revTotal,
    },
    recentWorkflows: ((wfRecentRes.data ?? []) as Array<Record<string, unknown>>).map((row) => ({
      id: String(row.id ?? ''),
      workflow_type: String(row.executor_kind ?? ''),
      current_state: String(row.status ?? ''),
      created_at: String(row.created_at ?? ''),
    })) as DashboardRecentWorkflow[],
    workflowStatusCounts,
    recentRevenues: (revRecentRes.data ?? []) as DashboardRecentRevenue[],
    orgMetrics,
  };
}

export async function FetchWorkflowDashboard(strOrgId: string): Promise<WorkflowDashboardData> {
  const t0 = nowMs();
  const [{ data: workflowsData }, { data: jobsData }] = await Promise.all([
    supabase
      .from('execution_tasks')
      .select('id, executor_kind, status, created_at, orchestration_graphs!inner(organization_id)')
      .eq('orchestration_graphs.organization_id', strOrgId)
      .order('created_at', { ascending: false })
      .limit(50),
    supabase
      .from('task_run_jobs')
      .select('id, execution_task_id, status, queued_at, updated_at, last_error')
      .eq('organization_id', strOrgId)
      .order('queued_at', { ascending: false })
      .limit(20),
  ]);

  if (shouldLogPerf()) {
    console.info('[perf][page][workflows]', {
      totalMs: Number((nowMs() - t0).toFixed(1)),
      workflowCount: workflowsData?.length ?? 0,
      jobCount: jobsData?.length ?? 0,
    });
  }

  return {
    workflows: ((workflowsData ?? []) as Array<Record<string, unknown>>).map((row) => ({
      id: String(row.id ?? ''),
      workflow_type: String(row.executor_kind ?? ''),
      current_state: String(row.status ?? ''),
      created_at: String(row.created_at ?? ''),
    })) as DashboardRecentWorkflow[],
    jobs: (jobsData ?? []) as WorkflowDashboardData['jobs'],
  };
}

export async function FetchFinanceDashboard(strOrgId: string): Promise<FinanceDashboardData> {
  const t0 = nowMs();
  const [{ data: revenuesData }, { data: contractsData }] = await Promise.all([
    supabase
      .from('revenue_records')
      .select('id, amount, source_description, import_timestamp')
      .eq('organization_id', strOrgId)
      .order('import_timestamp', { ascending: false })
      .limit(50),
    supabase
      .from('settlement_contracts')
      .select('id, stakeholder_type, stakeholder_ref_id, created_at')
      .eq('organization_id', strOrgId)
      .order('created_at', { ascending: false })
      .limit(20),
  ]);

  if (shouldLogPerf()) {
    console.info('[perf][page][finance]', {
      totalMs: Number((nowMs() - t0).toFixed(1)),
      revenueCount: revenuesData?.length ?? 0,
      contractCount: contractsData?.length ?? 0,
    });
  }

  return {
    revenues: (revenuesData ?? []) as FinanceDashboardData['revenues'],
    contracts: (contractsData ?? []) as FinanceDashboardData['contracts'],
  };
}

export async function FetchDirectivesDashboard(strOrgId: string): Promise<DirectivesDashboardData> {
  const t0 = nowMs();
  const { data, error } = await supabase
    .from('directives')
    .select('id, content, created_at')
    .eq('organization_id', strOrgId)
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) {
    throw new Error(error.message);
  }

  if (shouldLogPerf()) {
    console.info('[perf][page][directives]', {
      totalMs: Number((nowMs() - t0).toFixed(1)),
      directiveCount: data?.length ?? 0,
    });
  }

  return {
    directives: (data ?? []) as DirectivesDashboardData['directives'],
  };
}
