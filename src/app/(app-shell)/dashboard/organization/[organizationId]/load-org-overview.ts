/**
 * @file load-org-overview.ts
 * @brief 服务端聚合加载组织总览所需所有数据（替代客户端 6 个独立 effect）
 */
import 'server-only';

import { createSupabaseServer } from '@/lib/supabase/server';
import {
  mapRowToOrganizationMetricsSnapshot,
} from '@/lib/organization-metrics/map-snapshot-row';
import type { OrganizationCharterSnapshot } from '@/types/organization-charter';

export type OrgCommandAlerts = {
  failedTasks7d: number;
  pendingOffers: number;
  openGovernanceEvents: number;
};

export type OrgTodayActionKind = 'failedTask' | 'openRequest' | 'governance';

export type OrgTodayAction = {
  id: string;
  kind: OrgTodayActionKind;
  title: string;
  detail: string;
  href: string;
  createdAt: string;
};

export type OrgOverviewPayload = {
  orgName: string;
  charterCompletion: { filled: number; total: number } | null;
  activeEmployeeCount: number;
  governanceClosureRate: number | null;
  weeklyRevenue: number;
  alerts: OrgCommandAlerts;
  todayActions: OrgTodayAction[];
};

const CHARTER_FIELDS = [
  'vision',
  'mission',
  'domain',
  'constraintsJson',
  'budgetPolicyJson',
  'successMetricsJson',
  'governancePolicyJson',
] as const;

function computeCharterCompletion(
  snapshot: OrganizationCharterSnapshot | null,
): { filled: number; total: number } {
  const total = CHARTER_FIELDS.length;
  if (!snapshot?.currentVersion) return { filled: 0, total };
  const v = snapshot.currentVersion;
  let filled = 0;
  for (const key of CHARTER_FIELDS) {
    const val = v[key as keyof typeof v];
    if (val !== null && val !== undefined && val !== '' && !(typeof val === 'object' && Object.keys(val as object).length === 0)) {
      filled++;
    }
  }
  return { filled, total };
}

function parseCapabilityRequirements(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.filter((x): x is string => typeof x === 'string');
  }
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  }
  return [];
}

export async function loadOrgOverview(organizationId: string): Promise<OrgOverviewPayload> {
  const supabase = await createSupabaseServer();
  const oneWeekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

  const activeEmployeeCountPromise = supabase
    .from('ai_employees')
    .select('id', { count: 'exact', head: true })
    .eq('organization_id', organizationId)
    .eq('status', 'active');

  const [
    orgRes,
    charterRes,
    metricsRes,
    revenueRes,
    requestsRes,
    activeEmployeeCountRes,
    failedTasksRes,
    pendingOffersRes,
    openGovernanceRes,
  ] = await Promise.all([
    supabase.from('organizations').select('name').eq('id', organizationId).maybeSingle(),
    supabase
      .from('organization_charter_snapshots')
      .select('*')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false })
      .limit(1),
    supabase
      .from('organization_metrics_snapshots')
      .select('*')
      .eq('organization_id', organizationId)
      .maybeSingle(),
    supabase
      .from('revenue_records')
      .select('amount')
      .eq('organization_id', organizationId)
      .gte('import_timestamp', oneWeekAgo),
    supabase
      .from('recruitment_requests')
      .select('id, capability_requirements, request_status, staffing_reason, created_at')
      .eq('organization_id', organizationId)
      .eq('request_status', 'open')
      .order('created_at', { ascending: false })
      .limit(10),
    activeEmployeeCountPromise,
    supabase
      .from('execution_tasks')
      .select(
        'id, task_key, executor_kind, status, created_at, orchestration_graphs!inner(organization_id)',
      )
      .eq('orchestration_graphs.organization_id', organizationId)
      .eq('status', 'failed')
      .gte('created_at', oneWeekAgo)
      .order('created_at', { ascending: false })
      .limit(10),
    supabase
      .from('recruitment_offers')
      .select('id, staffing_reason, offer_status, created_at')
      .eq('organization_id', organizationId)
      .eq('offer_status', 'open')
      .order('created_at', { ascending: false })
      .limit(10),
    supabase
      .from('governance_events')
      .select('id, title, severity, status, resolved_at, created_at')
      .eq('organization_id', organizationId)
      .is('resolved_at', null)
      .order('created_at', { ascending: false })
      .limit(10),
  ]);

  const orgName = String((orgRes.data as Record<string, unknown> | null)?.name ?? '');

  let charterCompletion: { filled: number; total: number } | null = null;
  if (charterRes.data && charterRes.data.length > 0) {
    const row = charterRes.data[0] as Record<string, unknown>;
    const snapshot = {
      currentVersion: row.current_version as OrganizationCharterSnapshot['currentVersion'],
    } as OrganizationCharterSnapshot;
    charterCompletion = computeCharterCompletion(snapshot);
  }

  const activeEmployeeCount = activeEmployeeCountRes.count ?? 0;

  let governanceClosureRate: number | null = null;
  if (metricsRes.data) {
    try {
      const parsed = mapRowToOrganizationMetricsSnapshot(metricsRes.data as Record<string, unknown>);
      governanceClosureRate = parsed.metrics.governanceClosureRate;
    } catch {
      // ignore
    }
  }

  const weeklyRevenue = ((revenueRes.data ?? []) as Array<{ amount: number }>).reduce(
    (sum, r) => sum + Number(r.amount),
    0,
  );

  type RecruitmentRequestRow = {
    id: string;
    capability_requirements: unknown;
    request_status: string;
    staffing_reason?: string | null;
    created_at?: string | null;
  };
  let openRequestRows: RecruitmentRequestRow[] = [];
  if (!requestsRes.error && requestsRes.data) {
    const rawRows = requestsRes.data as Array<Record<string, unknown>>;
    openRequestRows = rawRows.map((r) => ({
      id: String(r.id ?? ''),
      capability_requirements: r.capability_requirements,
      request_status: String(r.request_status ?? ''),
      staffing_reason: r.staffing_reason as string | null | undefined,
      created_at: r.created_at as string | null | undefined,
    }));
  }

  const failedTaskRows = (failedTasksRes.data ?? []) as Array<Record<string, unknown>>;
  const pendingOfferRows = (pendingOffersRes.data ?? []) as Array<Record<string, unknown>>;
  const openGovernanceRows = (openGovernanceRes.data ?? []) as Array<Record<string, unknown>>;

  const alerts: OrgCommandAlerts = {
    failedTasks7d: failedTaskRows.length,
    pendingOffers: pendingOfferRows.length,
    openGovernanceEvents: openGovernanceRows.length,
  };

  const basePath = `/dashboard/organization/${organizationId}`;
  const todayActions: OrgTodayAction[] = [];
  for (const row of failedTaskRows.slice(0, 3)) {
    const id = String(row.id ?? '');
    todayActions.push({
      id: `failed-${id}`,
      kind: 'failedTask',
      title: String(row.task_key ?? id.slice(0, 8)),
      detail: String(row.executor_kind ?? ''),
      href: `${basePath}/execution`,
      createdAt: String(row.created_at ?? ''),
    });
  }
  for (const row of openGovernanceRows.slice(0, 3)) {
    const id = String(row.id ?? '');
    todayActions.push({
      id: `gov-${id}`,
      kind: 'governance',
      title: String(row.title ?? id.slice(0, 8)),
      detail: String(row.severity ?? row.status ?? ''),
      href: `${basePath}/governance`,
      createdAt: String(row.created_at ?? ''),
    });
  }
  for (const row of openRequestRows.slice(0, 3)) {
    todayActions.push({
      id: `req-${row.id}`,
      kind: 'openRequest',
      title:
        (row.staffing_reason ?? '').toString().trim() ||
        parseCapabilityRequirements(row.capability_requirements).slice(0, 2).join(', ') ||
        row.id.slice(0, 8),
      detail: parseCapabilityRequirements(row.capability_requirements).slice(0, 3).join(', '),
      href: `/dashboard/organization/staffing?organizationId=${organizationId}`,
      createdAt: String(row.created_at ?? ''),
    });
  }
  todayActions.sort((a, b) => {
    const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return tb - ta;
  });

  return {
    orgName,
    charterCompletion,
    activeEmployeeCount,
    governanceClosureRate,
    weeklyRevenue,
    alerts,
    todayActions: todayActions.slice(0, 5),
  };
}
