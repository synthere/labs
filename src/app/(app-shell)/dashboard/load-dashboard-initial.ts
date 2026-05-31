/**
 * @file load-dashboard-initial.ts
 * @brief Server Component 预取 dashboard 首页所需数据（替代客户端多级瀑布查询）
 */

import 'server-only';

import { loadFounderContext } from '@/lib/app-shell/load-founder-context';

import { DASHBOARD_ACTIVITY_FEED_LIMIT } from './dashboard-activity-feed-limit';

/** Parse `select('amount.sum()')` aggregate result from PostgREST / Supabase. */
function parseLedgerAmountSum(data: unknown): number {
  if (!Array.isArray(data) || data.length === 0) {
    return 0;
  }
  const row = data[0] as Record<string, unknown> | undefined;
  if (!row) {
    return 0;
  }
  const raw = row.sum ?? row.amount_sum;
  if (raw == null) {
    return 0;
  }
  const n = Number(raw);
  return Number.isFinite(n) ? Math.max(0, Math.abs(n)) : 0;
}

export type DashboardOrgSummary = {
  id: string;
  name: string;
  status: string;
  createdAt: string;
};

export type DashboardAggStats = {
  totalEmployees: number;
  /** Tasks created within the last 7 days (rolling window). */
  started7d: number;
  /** Tasks with status='completed' and created within the last 7 days. */
  completed7d: number;
  /** Sum of founder personal wallet + all founded organization wallet balances. */
  totalCreditsBalance: number;
  /** Sum of organization_credit_ledger amounts with direction in (all time; DB aggregate). */
  creditsLedgerInTotal: number;
  /** Sum of organization_credit_ledger amounts with direction out (all time; DB aggregate). */
  creditsLedgerOutTotal: number;
};

export type DashboardRecentWorkflow = {
  id: string;
  organization_id: string;
  workflow_type: string;
  current_state: string;
  created_at: string;
};

/** Recent execution tasks across orchestration graphs (appendix A observability). */
export type DashboardRecentOrchestrationTask = {
  id: string;
  organization_id: string;
  task_key: string;
  executor_kind: string;
  status: string;
  created_at: string;
};

export type DashboardRecentRevenue = {
  id: string;
  organization_id: string;
  source_description: string;
  amount: number;
  import_timestamp: string;
};

/** Aggregated execution_tasks count per status within the dashboard time window. */
export type DashboardWorkflowStatusBucket = {
  state: string;
  count: number;
};

/** Per-organization leaderboard row: started in last 7d (sort key) + open backlog now (info). */
export type DashboardOrgLeaderboardItem = {
  organizationId: string;
  orgName: string;
  status: string;
  /** Tasks created within the last 7 days for this organization (sort key). */
  started7d: number;
  /** Tasks currently in flight (status not in completed/cancelled), point-in-time snapshot. */
  openBacklogNow: number;
};

export type DashboardInitialPayload = {
  organizations: DashboardOrgSummary[];
  aggStats: DashboardAggStats;
  recentWorkflows: DashboardRecentWorkflow[];
  recentOrchestrationTasks: DashboardRecentOrchestrationTask[];
  workflowStatusCounts: DashboardWorkflowStatusBucket[];
  recentRevenues: DashboardRecentRevenue[];
  orgLeaderboard: DashboardOrgLeaderboardItem[];
} | null;

export async function loadDashboardInitial(): Promise<DashboardInitialPayload> {
  const { supabase, userId, organizations: founderOrganizations } = await loadFounderContext({
    includeOrganizations: true,
  });
  if (!userId) {
    return null;
  }

  const organizations: DashboardOrgSummary[] = founderOrganizations.map((organization) => ({
    id: organization.id,
    name: organization.name,
    status: organization.status,
    createdAt: organization.createdAt,
  }));

  if (organizations.length === 0) {
    return {
      organizations: [],
      aggStats: {
        totalEmployees: 0,
        started7d: 0,
        completed7d: 0,
        totalCreditsBalance: 0,
        creditsLedgerInTotal: 0,
        creditsLedgerOutTotal: 0,
      },
      recentWorkflows: [],
      recentOrchestrationTasks: [],
      workflowStatusCounts: [],
      recentRevenues: [],
      orgLeaderboard: [],
    };
  }

  const orgIds = organizations.map((organization) => organization.id);
  const oneWeekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

  const [employeeCountRes, graphRes, recentRevenueRes, orgWalletsRes, userWalletRes, ledgerOutSumRes, ledgerInSumRes] =
    await Promise.all([
      supabase
        .from('ai_employees')
        .select('id', { count: 'exact', head: true })
        .in('organization_id', orgIds),
      supabase
        .from('orchestration_graphs')
        .select('id, organization_id')
        .in('organization_id', orgIds)
        .limit(1000),
      supabase
        .from('revenue_records')
        .select('id, organization_id, source_description, amount, import_timestamp')
        .in('organization_id', orgIds)
        .order('import_timestamp', { ascending: false })
        .limit(10),
      supabase.from('organization_wallets').select('credit_balance').in('organization_id', orgIds),
      supabase.from('user_credit_wallets').select('credit_balance').eq('user_id', userId).maybeSingle(),
      supabase
        .from('organization_credit_ledger')
        .select('amount.sum()')
        .in('organization_id', orgIds)
        .eq('direction', 'out'),
      supabase
        .from('organization_credit_ledger')
        .select('amount.sum()')
        .in('organization_id', orgIds)
        .eq('direction', 'in'),
    ]);

  const revenues = (recentRevenueRes.data ?? []) as DashboardRecentRevenue[];

  const orgWalletRows = (orgWalletsRes.data ?? []) as Array<{ credit_balance: string | number | null }>;
  let totalCreditsBalance = orgWalletRows.reduce(
    (sum, row) => sum + Number(row.credit_balance ?? 0),
    0,
  );
  totalCreditsBalance += Number((userWalletRes.data as { credit_balance?: string | number } | null)?.credit_balance ?? 0);

  const creditsLedgerOutTotal = parseLedgerAmountSum(ledgerOutSumRes.data);
  const creditsLedgerInTotal = parseLedgerAmountSum(ledgerInSumRes.data);

  const graphRows = (graphRes.data ?? []) as Array<{ id: string; organization_id: string }>;
  const graphOrgById = new Map<string, string>(
    graphRows.map((g) => [g.id, g.organization_id]),
  );
  const graphIds = graphRows.map((g) => g.id);

  let workflows: DashboardRecentWorkflow[] = [];
  let recentOrchestrationTasks: DashboardRecentOrchestrationTask[] = [];
  let workflowStatusCounts: DashboardWorkflowStatusBucket[] = [];
  let started7d = 0;
  let completed7d = 0;
  const started7dByOrg = new Map<string, number>();
  const openBacklogByOrg = new Map<string, number>();

  if (graphIds.length > 0) {
    const [
      recentWorkflowsRes,
      recentOrchTasksRes,
      statusBucketsRes,
      started7dCountRes,
      started7dBreakdownRes,
      backlogBreakdownRes,
      completed7dCountRes,
    ] = await Promise.all([
      supabase
        .from('execution_tasks')
        .select('id, executor_kind, status, created_at, orchestration_graph_id')
        .in('orchestration_graph_id', graphIds)
        .gte('created_at', oneWeekAgo)
        .order('created_at', { ascending: false })
        .limit(5),
      supabase
        .from('execution_tasks')
        .select('id, task_key, executor_kind, status, created_at, orchestration_graph_id')
        .in('orchestration_graph_id', graphIds)
        .order('created_at', { ascending: false })
        .limit(20),
      supabase
        .from('execution_tasks')
        .select('status')
        .in('orchestration_graph_id', graphIds)
        .gte('created_at', oneWeekAgo)
        .limit(2000),
      supabase
        .from('execution_tasks')
        .select('id', { count: 'exact', head: true })
        .in('orchestration_graph_id', graphIds)
        .gte('created_at', oneWeekAgo),
      supabase
        .from('execution_tasks')
        .select('orchestration_graph_id')
        .in('orchestration_graph_id', graphIds)
        .gte('created_at', oneWeekAgo)
        .limit(2000),
      supabase
        .from('execution_tasks')
        .select('orchestration_graph_id')
        .in('orchestration_graph_id', graphIds)
        .neq('status', 'completed')
        .neq('status', 'cancelled')
        .limit(2000),
      supabase
        .from('execution_tasks')
        .select('id', { count: 'exact', head: true })
        .in('orchestration_graph_id', graphIds)
        .eq('status', 'completed')
        .gte('created_at', oneWeekAgo),
    ]);

    const recentWorkflowRows = (recentWorkflowsRes.data ?? []) as Array<Record<string, unknown>>;
    workflows = recentWorkflowRows.map((row) => {
      const gid = String(row.orchestration_graph_id ?? '');
      return {
        id: String(row.id ?? ''),
        organization_id: graphOrgById.get(gid) ?? '',
        workflow_type: String(row.executor_kind ?? ''),
        current_state: String(row.status ?? ''),
        created_at: String(row.created_at ?? ''),
      };
    });
    const recentOrchTaskRows = (recentOrchTasksRes.data ?? []) as Array<Record<string, unknown>>;
    recentOrchestrationTasks = recentOrchTaskRows.map((row) => {
      const gid = String(row.orchestration_graph_id ?? '');
      return {
        id: String(row.id ?? ''),
        organization_id: graphOrgById.get(gid) ?? '',
        task_key: String(row.task_key ?? ''),
        executor_kind: String(row.executor_kind ?? ''),
        status: String(row.status ?? ''),
        created_at: String(row.created_at ?? ''),
      };
    });

    const statusBucketRows = (statusBucketsRes.data ?? []) as Array<{ status: string | null }>;
    const statusTally = new Map<string, number>();
    for (const row of statusBucketRows) {
      const state = String(row.status ?? '').trim();
      if (state.length === 0) {
        continue;
      }
      statusTally.set(state, (statusTally.get(state) ?? 0) + 1);
    }
    workflowStatusCounts = [...statusTally.entries()]
      .map(([state, count]) => ({ state, count }))
      .sort((a, b) => b.count - a.count);

    started7d = started7dCountRes.count ?? 0;
    completed7d = completed7dCountRes.count ?? 0;

    const started7dBreakdownRows = (started7dBreakdownRes.data ?? []) as Array<{
      orchestration_graph_id: string | null;
    }>;
    for (const row of started7dBreakdownRows) {
      const gid = String(row.orchestration_graph_id ?? '');
      const orgId = graphOrgById.get(gid);
      if (!orgId) {
        continue;
      }
      started7dByOrg.set(orgId, (started7dByOrg.get(orgId) ?? 0) + 1);
    }

    const backlogBreakdownRows = (backlogBreakdownRes.data ?? []) as Array<{
      orchestration_graph_id: string | null;
    }>;
    for (const row of backlogBreakdownRows) {
      const gid = String(row.orchestration_graph_id ?? '');
      const orgId = graphOrgById.get(gid);
      if (!orgId) {
        continue;
      }
      openBacklogByOrg.set(orgId, (openBacklogByOrg.get(orgId) ?? 0) + 1);
    }
  }

  const orgLeaderboard: DashboardOrgLeaderboardItem[] = organizations
    .map((organization) => ({
      organizationId: organization.id,
      orgName: organization.name,
      status: organization.status,
      started7d: started7dByOrg.get(organization.id) ?? 0,
      openBacklogNow: openBacklogByOrg.get(organization.id) ?? 0,
    }))
    .sort((a, b) => {
      if (b.started7d !== a.started7d) {
        return b.started7d - a.started7d;
      }
      return a.orgName.localeCompare(b.orgName);
    });

  return {
    organizations,
    aggStats: {
      totalEmployees: employeeCountRes.count ?? 0,
      started7d,
      completed7d,
      totalCreditsBalance,
      creditsLedgerInTotal,
      creditsLedgerOutTotal,
    },
    recentWorkflows: workflows,
    recentOrchestrationTasks,
    workflowStatusCounts,
    recentRevenues: revenues.slice(0, DASHBOARD_ACTIVITY_FEED_LIMIT),
    orgLeaderboard,
  };
}
