// ============================================================
// MetricsTrackingService
// Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.6
// ============================================================

import { EXECUTION_TASK_EXECUTOR_KINDS } from '@/domain/execution/execution-plan-schema';
import { getWorkflowDbClientOrServer } from '@/lib/supabase/workflow-db-context';
import type { OrganizationDashboardMetrics } from '@/types/organization-metrics';

function nowMs(): number {
  return (typeof performance !== 'undefined' && typeof performance.now === 'function')
    ? performance.now()
    : Date.now();
}

function shouldLogPerf(): boolean {
  return process.env.NODE_ENV !== 'production' || process.env.NEXT_PERF_LOG === '1';
}

async function timed<T>(label: string, fn: () => Promise<T>): Promise<{ value: T; ms: number; label: string }> {
  const start = nowMs();
  const value = await fn();
  return { value, ms: nowMs() - start, label };
}

// ---- Types ----

export interface StabilityMetric {
  orgId: string;
  weeklyOutputs: number[]; // 最近4周的产出数
  meetsTarget: boolean;    // 每周 >= 3 篇
}

export interface FluencyMetric {
  orgId: string;
  averageRevisions: number;
}

export interface CoverageMetric {
  orgId: string;
  externalRevenue: number;
  aiDividends: number;
  ratio: number;
  meetsTarget: boolean; // ratio >= 0.1 (10%)
}

export interface InterventionMetric {
  orgId: string;
  totalInterventions: number;
  weeks: number;
  ratePerWeek: number;
}

export interface Alert {
  metricName: string;
  currentValue: number;
  threshold: number;
  organizationId: string;
  severity: 'warning' | 'critical';
}

export interface MetricCheck {
  metricName: string;
  currentValue: number;
  threshold: number;
  organizationId: string;
}

export interface OrgEmployeeCount {
  orgId: string;
  employeeCount: number;
  meetsTarget: boolean; // 3-5 employees
}

export interface MilestoneData {
  activeOrganizationCount: number;
  employeesPerOrganization: OrgEmployeeCount[];
  monthlyCompletedWorkflows: number;
  totalWorkflowOutputs: number;
  breakEvenOrganizationCount: number;
  memoryBankUsage: number;
  humanInterventionRate: number;
}

export interface DashboardData {
  stability: StabilityMetric[];
  fluency: FluencyMetric[];
  coverage: CoverageMetric[];
  intervention: InterventionMetric[];
  alerts: Alert[];
  milestone?: MilestoneData;
}

export interface OrganizationTaskQualityMetrics {
  orgId: string;
  onTimeDeliveryRate: number;
  firstPassAcceptanceRate: number;
  rejectRate: number;
  averageRevisionRounds: number;
  taskCount: number;
}

// ---- Pure functions ----

export function computeStability(weeklyOutputs: number[]): { meetsTarget: boolean } {
  if (weeklyOutputs.length === 0) {
    return { meetsTarget: false };
  }
  const meetsTarget = weeklyOutputs.length >= 4 && weeklyOutputs.every((count) => count >= 3);
  return { meetsTarget };
}

export function computeFluency(revisionCounts: number[]): { averageRevisions: number } {
  if (revisionCounts.length === 0) {
    return { averageRevisions: 0 };
  }
  const sum = revisionCounts.reduce((acc, val) => acc + val, 0);
  return { averageRevisions: sum / revisionCounts.length };
}

export function computeCoverage(
  externalRevenue: number,
  aiDividends: number,
): { ratio: number; meetsTarget: boolean } {
  if (aiDividends === 0) {
    return { ratio: externalRevenue > 0 ? Infinity : 0, meetsTarget: externalRevenue > 0 };
  }
  const ratio = externalRevenue / aiDividends;
  return { ratio, meetsTarget: ratio >= 0.1 };
}

export function computeInterventionRate(
  interventions: number,
  weeks: number,
): { ratePerWeek: number } {
  if (weeks <= 0) {
    return { ratePerWeek: 0 };
  }
  return { ratePerWeek: interventions / weeks };
}

export function computeRatio(numerator: number, denominator: number): number {
  if (denominator <= 0) {
    return 0;
  }
  return numerator / denominator;
}

export function computeActivityScore(taskCount: number, activeWorkflowCount: number): number {
  const taskSignal = Math.min(taskCount, 20) / 20;
  const workflowSignal = Math.min(activeWorkflowCount, 5) / 5;
  return Math.round((taskSignal * 0.7 + workflowSignal * 0.3) * 1000) / 10;
}

export function computeTaskDiversityIndex(
  uniqueTaskTypeCount: number,
  totalAvailableTaskTypes: number,
): number {
  return computeRatio(uniqueTaskTypeCount, totalAvailableTaskTypes);
}

export function computeGovernanceClosureRate(
  internalResolvedCount: number,
  totalGovernanceEvents: number,
): number {
  return computeRatio(internalResolvedCount, totalGovernanceEvents);
}

export function generateAlerts(metrics: MetricCheck[]): Alert[] {
  const alerts: Alert[] = [];
  for (const m of metrics) {
    if (m.currentValue < m.threshold) {
      const severity: 'warning' | 'critical' =
        m.currentValue < m.threshold * 0.5 ? 'critical' : 'warning';
      alerts.push({
        metricName: m.metricName,
        currentValue: m.currentValue,
        threshold: m.threshold,
        organizationId: m.organizationId,
        severity,
      });
    }
  }
  return alerts;
}

// ---- Async service functions (Supabase queries) ----

export async function getContentOutputStability(orgId: string): Promise<StabilityMetric> {
  const supabase = await getWorkflowDbClientOrServer();
  const now = new Date();
  const fourWeeksAgo = new Date(now.getTime() - 4 * 7 * 24 * 60 * 60 * 1000);

  const { data, error } = await supabase
    .from('metric_snapshots')
    .select('value, recorded_at')
    .eq('organization_id', orgId)
    .eq('metric_name', 'weekly_content_output')
    .gte('recorded_at', fourWeeksAgo.toISOString())
    .lte('recorded_at', now.toISOString());

  if (error) {
    throw new Error(`Failed to fetch content output stability: ${error.message}`);
  }

  const weeklyOutputs = ((data ?? []) as Record<string, unknown>[]).map((row) =>
    Number(row.value),
  );
  const { meetsTarget } = computeStability(weeklyOutputs);

  return { orgId, weeklyOutputs, meetsTarget };
}

export async function getCollaborationFluency(orgId: string): Promise<FluencyMetric> {
  const supabase = await getWorkflowDbClientOrServer();
  const { data, error } = await supabase
    .from('metric_snapshots')
    .select('value')
    .eq('organization_id', orgId)
    .eq('metric_name', 'revision_count');

  if (error) {
    throw new Error(`Failed to fetch collaboration fluency: ${error.message}`);
  }

  const revisionCounts = ((data ?? []) as Record<string, unknown>[]).map((row) =>
    Number(row.value),
  );
  const { averageRevisions } = computeFluency(revisionCounts);

  return { orgId, averageRevisions };
}

export async function getRevenueCoverage(orgId: string): Promise<CoverageMetric> {
  const supabase = await getWorkflowDbClientOrServer();
  // Fetch external revenue total
  const { data: revenueData, error: revenueError } = await supabase
    .from('metric_snapshots')
    .select('value')
    .eq('organization_id', orgId)
    .eq('metric_name', 'external_revenue');

  if (revenueError) {
    throw new Error(`Failed to fetch revenue data: ${revenueError.message}`);
  }

  // Fetch AI dividends total
  const { data: dividendData, error: dividendError } = await supabase
    .from('metric_snapshots')
    .select('value')
    .eq('organization_id', orgId)
    .eq('metric_name', 'ai_dividends');

  if (dividendError) {
    throw new Error(`Failed to fetch dividend data: ${dividendError.message}`);
  }

  const externalRevenue = ((revenueData ?? []) as Record<string, unknown>[]).reduce(
    (sum, row) => sum + Number(row.value),
    0,
  );
  const aiDividends = ((dividendData ?? []) as Record<string, unknown>[]).reduce(
    (sum, row) => sum + Number(row.value),
    0,
  );

  const { ratio, meetsTarget } = computeCoverage(externalRevenue, aiDividends);

  return { orgId, externalRevenue, aiDividends, ratio, meetsTarget };
}

export async function getHumanInterventionFrequency(
  orgId: string,
): Promise<InterventionMetric> {
  const supabase = await getWorkflowDbClientOrServer();
  const { data, error } = await supabase
    .from('metric_snapshots')
    .select('value')
    .eq('organization_id', orgId)
    .eq('metric_name', 'human_intervention');

  if (error) {
    throw new Error(`Failed to fetch intervention data: ${error.message}`);
  }

  const rows = (data ?? []) as Record<string, unknown>[];
  const totalInterventions = rows.reduce((sum, row) => sum + Number(row.value), 0);
  const weeks = rows.length || 1;
  const { ratePerWeek } = computeInterventionRate(totalInterventions, weeks);

  return { orgId, totalInterventions, weeks, ratePerWeek };
}

function parseIsoDate(value: unknown): Date | null {
  if (typeof value !== 'string' && typeof value !== 'number') {
    return null;
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export async function getOrganizationTaskQualityMetrics(
  orgId: string,
): Promise<OrganizationTaskQualityMetrics> {
  const supabase = await getWorkflowDbClientOrServer();
  const windowStart = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

  const { data: employeeRows, error: employeeError } = await supabase
    .from('ai_employees')
    .select('id')
    .eq('organization_id', orgId);

  if (employeeError) {
    throw new Error(`Failed to fetch organization employees: ${employeeError.message}`);
  }

  const employeeIds = ((employeeRows ?? []) as Record<string, unknown>[])
    .map((row) => row.id as string)
    .filter(Boolean);

  if (employeeIds.length === 0) {
    return {
      orgId,
      onTimeDeliveryRate: 0,
      firstPassAcceptanceRate: 0,
      rejectRate: 0,
      averageRevisionRounds: 0,
      taskCount: 0,
    };
  }

  const { data: assignmentRows, error: assignmentError } = await supabase
    .from('task_messages')
    .select('task_id, payload, created_at')
    .eq('message_type', 'assignment')
    .in('receiver_id', employeeIds)
    .gte('created_at', windowStart);

  if (assignmentError) {
    throw new Error(`Failed to fetch organization assignments: ${assignmentError.message}`);
  }

  const assignments = (assignmentRows ?? []) as Record<string, unknown>[];
  const taskIds = assignments.map((row) => row.task_id as string).filter(Boolean);

  if (taskIds.length === 0) {
    return {
      orgId,
      onTimeDeliveryRate: 0,
      firstPassAcceptanceRate: 0,
      rejectRate: 0,
      averageRevisionRounds: 0,
      taskCount: 0,
    };
  }

  const { data: deliveryRows, error: deliveryError } = await supabase
    .from('task_messages')
    .select('task_id, payload, created_at')
    .eq('message_type', 'delivery')
    .in('task_id', taskIds);

  if (deliveryError) {
    throw new Error(`Failed to fetch organization deliveries: ${deliveryError.message}`);
  }

  const { data: feedbackRows, error: feedbackError } = await supabase
    .from('task_messages')
    .select('task_id, payload, created_at')
    .eq('message_type', 'feedback')
    .in('task_id', taskIds);

  if (feedbackError) {
    throw new Error(`Failed to fetch organization feedback: ${feedbackError.message}`);
  }

  const deliveriesByTask = new Map<string, Record<string, unknown>[]>();
  for (const row of (deliveryRows ?? []) as Record<string, unknown>[]) {
    const taskId = row.task_id as string;
    const bucket = deliveriesByTask.get(taskId) ?? [];
    bucket.push(row);
    deliveriesByTask.set(taskId, bucket);
  }

  const feedbackByTask = new Map<string, Record<string, unknown>[]>();
  for (const row of (feedbackRows ?? []) as Record<string, unknown>[]) {
    const taskId = row.task_id as string;
    const bucket = feedbackByTask.get(taskId) ?? [];
    bucket.push(row);
    feedbackByTask.set(taskId, bucket);
  }

  let onTimeCount = 0;
  let firstPassAcceptedCount = 0;
  let rejectedCount = 0;
  let tasksWithFeedback = 0;
  let totalRevisionRounds = 0;

  for (const assignment of assignments) {
    const taskId = assignment.task_id as string;
    const payload = (assignment.payload ?? {}) as Record<string, unknown>;
    const deadline = parseIsoDate(payload.deadline);

    const deliveries = [...(deliveriesByTask.get(taskId) ?? [])].sort(
      (a, b) => new Date(a.created_at as string).getTime() - new Date(b.created_at as string).getTime(),
    );
    const feedback = [...(feedbackByTask.get(taskId) ?? [])].sort(
      (a, b) => new Date(a.created_at as string).getTime() - new Date(b.created_at as string).getTime(),
    );

    if (deliveries.length > 0) {
      const firstDeliveryPayload = (deliveries[0].payload ?? {}) as Record<string, unknown>;
      const firstDeliveryTime =
        parseIsoDate(firstDeliveryPayload.deliveryTime) ??
        parseIsoDate(deliveries[0].created_at) ??
        new Date(deliveries[0].created_at as string);
      if (deadline && firstDeliveryTime && firstDeliveryTime.getTime() <= deadline.getTime()) {
        onTimeCount += 1;
      }
    }

    if (feedback.length > 0) {
      tasksWithFeedback += 1;
      const firstFeedbackPayload = (feedback[0].payload ?? {}) as Record<string, unknown>;
      if (firstFeedbackPayload.acceptanceStatus === 'accepted') {
        firstPassAcceptedCount += 1;
      }
      if (
        feedback.some(
          (row) => ((row.payload ?? {}) as Record<string, unknown>).acceptanceStatus === 'rejected',
        )
      ) {
        rejectedCount += 1;
      }
    }

    if (deliveries.length > 0) {
      const maxRevision = deliveries.reduce((max, row) => {
        const deliveryPayload = (row.payload ?? {}) as Record<string, unknown>;
        const revisionRound = Number(deliveryPayload.revisionRound);
        if (Number.isInteger(revisionRound) && revisionRound >= 1) {
          return Math.max(max, revisionRound);
        }
        return max;
      }, 0);
      totalRevisionRounds += maxRevision > 0 ? maxRevision : deliveries.length;
    }
  }

  return {
    orgId,
    onTimeDeliveryRate: computeRatio(onTimeCount, taskIds.length),
    firstPassAcceptanceRate: computeRatio(firstPassAcceptedCount, tasksWithFeedback),
    rejectRate: computeRatio(rejectedCount, tasksWithFeedback),
    averageRevisionRounds: computeRatio(totalRevisionRounds, taskIds.length),
    taskCount: taskIds.length,
  };
}

export async function computeOrganizationDashboardMetrics(
  orgId: string,
): Promise<OrganizationDashboardMetrics> {
  const totalStart = nowMs();
  const supabase = await getWorkflowDbClientOrServer();
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const perf: Record<string, number> = {};

  let workflowRows: Array<{ status: string | null }> = [];
  let orgGraphIds: string[] = [];
  let governanceRows: Array<{ status: string | null }> = [];
  let taskRows: Array<{ executor_kind: string | null }> = [];
  let taskRunRows: Array<{
    status: string | null;
    queued_at: string | null;
    finished_at: string | null;
    result_json: Record<string, unknown> | null;
  }> = [];
  let strategicPlanJobRows: Array<{ status: string | null }> = [];

  await Promise.all([
    timed('workflows', async () => {
      const { data: graphs, error: graphError } = await supabase
        .from('orchestration_graphs')
        .select('id')
        .eq('organization_id', orgId);
      if (graphError) {
        throw new Error(`Failed to fetch orchestration graphs: ${graphError.message}`);
      }
      const graphIds = ((graphs ?? []) as Array<{ id: string | null }>)
        .map((row) => row.id)
        .filter((value): value is string => typeof value === 'string' && value.length > 0);
      if (graphIds.length === 0) {
        return [] as Array<{ status: string | null }>;
      }
      const { data, error } = await supabase
        .from('execution_tasks')
        .select('status')
        .in('orchestration_graph_id', graphIds)
        .gte('created_at', thirtyDaysAgo);
      if (error) {
        throw new Error(`Failed to fetch execution tasks: ${error.message}`);
      }
      return (data ?? []) as Array<{ status: string | null }>;
    })
      .then(({ value, ms }) => {
        workflowRows = value;
        perf.workflowsMs = Number(ms.toFixed(1));
      })
      .catch((error) => {
        console.error(`[metrics] Failed to fetch workflows for org ${orgId}:`, error);
      }),
    timed('graphs', async () => {
      const { data, error } = await supabase
        .from('orchestration_graphs')
        .select('id')
        .eq('organization_id', orgId);
      if (error) {
        throw new Error(`Failed to fetch orchestration graphs: ${error.message}`);
      }
      return ((data ?? []) as Array<{ id: string | null }>)
        .map((row) => row.id)
        .filter((value): value is string => typeof value === 'string' && value.length > 0);
    })
      .then(({ value, ms }) => {
        orgGraphIds = value;
        perf.graphsMs = Number(ms.toFixed(1));
      })
      .catch((error) => {
        console.error(`[metrics] Failed to fetch orchestration graphs for org ${orgId}:`, error);
      }),
    timed('governance', async () => {
      const { data, error } = await supabase
        .from('governance_events')
        .select('status')
        .eq('organization_id', orgId);
      if (error) {
        throw new Error(`Failed to fetch governance events: ${error.message}`);
      }
      return (data ?? []) as Array<{ status: string | null }>;
    })
      .then(({ value, ms }) => {
        governanceRows = value;
        perf.governanceMs = Number(ms.toFixed(1));
      })
      .catch((error) => {
        console.error(`[metrics] Failed to fetch governance events for org ${orgId}:`, error);
      }),
    timed('taskRunJobs', async () => {
      const { data, error } = await supabase
        .from('task_run_jobs')
        .select('status,queued_at,finished_at,result_json')
        .eq('organization_id', orgId)
        .gte('created_at', thirtyDaysAgo);
      if (error) {
        throw new Error(`Failed to fetch task run jobs: ${error.message}`);
      }
      return (data ?? []) as Array<{
        status: string | null;
        queued_at: string | null;
        finished_at: string | null;
        result_json: Record<string, unknown> | null;
      }>;
    })
      .then(({ value, ms }) => {
        taskRunRows = value;
        perf.taskRunJobsMs = Number(ms.toFixed(1));
      })
      .catch((error) => {
        console.error(`[metrics] Failed to fetch task run jobs for org ${orgId}:`, error);
      }),
    timed('strategicPlanJobs', async () => {
      const { data, error } = await supabase
        .from('strategic_plan_jobs')
        .select('status')
        .eq('organization_id', orgId)
        .gte('created_at', thirtyDaysAgo);
      if (error) {
        throw new Error(`Failed to fetch strategic plan jobs: ${error.message}`);
      }
      return (data ?? []) as Array<{ status: string | null }>;
    })
      .then(({ value, ms }) => {
        strategicPlanJobRows = value;
        perf.strategicPlanJobsMs = Number(ms.toFixed(1));
      })
      .catch((error) => {
        console.error(`[metrics] Failed to fetch strategic plan jobs for org ${orgId}:`, error);
      }),
  ]);

  if (orgGraphIds.length > 0) {
    await timed('tasks', async () => {
      const { data, error } = await supabase
        .from('execution_tasks')
        .select('executor_kind')
        .in('orchestration_graph_id', orgGraphIds)
        .gte('created_at', thirtyDaysAgo);
      if (error) {
        throw new Error(`Failed to fetch execution tasks: ${error.message}`);
      }
      return (data ?? []) as Array<{ executor_kind: string | null }>;
    })
      .then(({ value, ms }) => {
        taskRows = value;
        perf.tasksMs = Number(ms.toFixed(1));
      })
      .catch((error) => {
        console.error(`[metrics] Failed to fetch execution tasks for org ${orgId}:`, error);
      });
  } else {
    perf.tasksMs = 0;
  }

  const activeWorkflowCount = workflowRows.filter(
    (row) => row.status !== 'completed' && row.status !== 'cancelled',
  ).length;
  const taskCount = taskRows.length;
  const uniqueTaskTypes = new Set(
    taskRows
      .map((row) => row.executor_kind)
      .filter((value): value is string => typeof value === 'string' && value.length > 0),
  );
  const totalAvailableTaskTypes = EXECUTION_TASK_EXECUTOR_KINDS.length;
  const internalResolvedCount = governanceRows.filter(
    (row) => row.status === 'internal_resolved',
  ).length;
  const escalatedCount = governanceRows.filter(
    (row) => row.status === 'escalated_to_founder',
  ).length;
  const successfulTaskRunRows = taskRunRows.filter((row) => row.status === 'succeeded');
  const highFidelityRuns = successfulTaskRunRows.filter((row) => {
    const resultJson = row.result_json ?? {};
    const resultType = typeof resultJson.resultType === 'string' ? resultJson.resultType : '';
    return resultType !== '' && resultType !== 'runtime_fallback_artifact';
  }).length;
  const recoveryDurationsMs = successfulTaskRunRows
    .map((row) => {
      const queuedAt = row.queued_at ? new Date(row.queued_at).getTime() : NaN;
      const finishedAt = row.finished_at ? new Date(row.finished_at).getTime() : NaN;
      if (!Number.isFinite(queuedAt) || !Number.isFinite(finishedAt)) {
        return null;
      }
      return Math.max(0, finishedAt - queuedAt);
    })
    .filter((value): value is number => value !== null);

  const activityScore = computeActivityScore(taskCount, activeWorkflowCount);
  const taskDiversityIndex = computeTaskDiversityIndex(uniqueTaskTypes.size, totalAvailableTaskTypes);
  const governanceClosureRate = computeGovernanceClosureRate(internalResolvedCount, governanceRows.length);
  const autoRecoveryRate = computeRatio(internalResolvedCount, governanceRows.length);
  const escalationRate = computeRatio(escalatedCount, governanceRows.length);
  const executionFidelityRate = computeRatio(highFidelityRuns, successfulTaskRunRows.length);
  const replanTriggerCount = strategicPlanJobRows.length;
  const meanRecoveryTimeMs = computeRatio(
    recoveryDurationsMs.reduce((sum, value) => sum + value, 0),
    recoveryDurationsMs.length,
  );

  if (shouldLogPerf()) {
    console.info('[perf][metrics]', {
      orgId,
      workflowsMs: perf.workflowsMs ?? 0,
      graphsMs: perf.graphsMs ?? 0,
      tasksMs: perf.tasksMs ?? 0,
      governanceMs: perf.governanceMs ?? 0,
      taskRunJobsMs: perf.taskRunJobsMs ?? 0,
      strategicPlanJobsMs: perf.strategicPlanJobsMs ?? 0,
      activeWorkflowCount,
      taskCount,
      uniqueTaskTypeCount: uniqueTaskTypes.size,
      totalAvailableTaskTypes,
      governanceEventCount: governanceRows.length,
      escalatedCount,
      replanTriggerCount,
      totalMs: Number((nowMs() - totalStart).toFixed(1)),
    });
  }

  return {
    orgId,
    activityScore,
    taskDiversityIndex,
    governanceClosureRate,
    autoRecoveryRate,
    escalationRate,
    executionFidelityRate,
    replanTriggerCount,
    meanRecoveryTimeMs,
  };
}

export async function getOrganizationDashboardMetrics(
  orgId: string,
): Promise<OrganizationDashboardMetrics> {
  return computeOrganizationDashboardMetrics(orgId);
}

export async function checkThresholds(): Promise<Alert[]> {
  const supabase = await getWorkflowDbClientOrServer();
  // Fetch all organizations
  const { data: orgs, error: orgsError } = await supabase
    .from('organizations')
    .select('id');

  if (orgsError) {
    throw new Error(`Failed to fetch organizations: ${orgsError.message}`);
  }

  const metricChecks: MetricCheck[] = [];

  for (const org of (orgs ?? []) as Record<string, unknown>[]) {
    const orgId = org.id as string;

    const stability = await getContentOutputStability(orgId);
    const weeklyAvg =
      stability.weeklyOutputs.length > 0
        ? stability.weeklyOutputs.reduce((a, b) => a + b, 0) / stability.weeklyOutputs.length
        : 0;
    metricChecks.push({
      metricName: 'content_output_stability',
      currentValue: weeklyAvg,
      threshold: 3,
      organizationId: orgId,
    });

    const coverage = await getRevenueCoverage(orgId);
    metricChecks.push({
      metricName: 'revenue_coverage',
      currentValue: coverage.ratio === Infinity ? 1 : coverage.ratio,
      threshold: 0.1,
      organizationId: orgId,
    });

    const intervention = await getHumanInterventionFrequency(orgId);
    // For intervention, lower is better — alert when rate exceeds target.
    // We invert: threshold check is currentValue < threshold, so we use
    // (1 / ratePerWeek) vs (1 / targetRate) to keep the same direction.
    // Simpler: just add alert directly if rate > 1.
    // We'll handle intervention separately below.
    metricChecks.push({
      metricName: 'human_intervention_frequency',
      // Invert: higher "score" = fewer interventions = better
      currentValue: intervention.ratePerWeek <= 0 ? 10 : 1 / intervention.ratePerWeek,
      threshold: 1, // 1/1 = target of 1 intervention per week
      organizationId: orgId,
    });

    const { data: governanceRows, error: governanceError } = await supabase
      .from('governance_events')
      .select('status')
      .eq('organization_id', orgId);
    if (governanceError) {
      throw new Error(`Failed to fetch governance events: ${governanceError.message}`);
    }
    const governanceEvents = (governanceRows ?? []) as Array<{ status: string }>;
    const internalResolvedCount = governanceEvents.filter((row) => row.status === 'internal_resolved').length;
    const escalatedCount = governanceEvents.filter((row) => row.status === 'escalated_to_founder').length;
    const internalClosureRate = computeRatio(internalResolvedCount, governanceEvents.length);
    const escalationRate = computeRatio(escalatedCount, governanceEvents.length);
    if (governanceEvents.length > 0 && internalClosureRate < escalationRate) {
      metricChecks.push({
        metricName: 'governance_internal_closure_vs_escalation',
        currentValue: internalClosureRate,
        threshold: escalationRate,
        organizationId: orgId,
      });
    }
  }

  const alerts = generateAlerts(metricChecks);

  // Persist alerts
  if (alerts.length > 0) {
    const { error: insertError } = await supabase.from('alerts').insert(
      alerts.map((a) => ({
        metric_name: a.metricName,
        current_value: a.currentValue,
        threshold: a.threshold,
        organization_id: a.organizationId,
        severity: a.severity,
      })),
    );
    if (insertError) {
      throw new Error(`Failed to persist alerts: ${insertError.message}`);
    }
  }

  return alerts;
}

export async function getDashboardData(): Promise<DashboardData> {
  const supabase = await getWorkflowDbClientOrServer();
  const { data: orgs, error: orgsError } = await supabase
    .from('organizations')
    .select('id');

  if (orgsError) {
    throw new Error(`Failed to fetch organizations: ${orgsError.message}`);
  }

  const stability: StabilityMetric[] = [];
  const fluency: FluencyMetric[] = [];
  const coverage: CoverageMetric[] = [];
  const intervention: InterventionMetric[] = [];

  for (const org of (orgs ?? []) as Record<string, unknown>[]) {
    const orgId = org.id as string;
    stability.push(await getContentOutputStability(orgId));
    fluency.push(await getCollaborationFluency(orgId));
    coverage.push(await getRevenueCoverage(orgId));
    intervention.push(await getHumanInterventionFrequency(orgId));
  }

  const alerts = await checkThresholds();

  const milestone = await getMilestoneData();

  return { stability, fluency, coverage, intervention, alerts, milestone };
}

// ---- Milestone pure functions ----

export function isWithinEmployeeRange(count: number, min: number, max: number): boolean {
  return count >= min && count <= max;
}

export function computeMilestoneAlerts(milestone: MilestoneData): Alert[] {
  const alerts: Alert[] = [];

  if (milestone.activeOrganizationCount < 5) {
    alerts.push({
      metricName: 'active_organization_count',
      currentValue: milestone.activeOrganizationCount,
      threshold: 5,
      organizationId: 'platform',
      severity: milestone.activeOrganizationCount < 2.5 ? 'critical' : 'warning',
    });
  }

  if (milestone.monthlyCompletedWorkflows < 50) {
    alerts.push({
      metricName: 'monthly_completed_workflows',
      currentValue: milestone.monthlyCompletedWorkflows,
      threshold: 50,
      organizationId: 'platform',
      severity: milestone.monthlyCompletedWorkflows < 25 ? 'critical' : 'warning',
    });
  }

  if (milestone.totalWorkflowOutputs < 1_000_000) {
    alerts.push({
      metricName: 'total_workflow_outputs',
      currentValue: milestone.totalWorkflowOutputs,
      threshold: 1_000_000,
      organizationId: 'platform',
      severity: milestone.totalWorkflowOutputs < 500_000 ? 'critical' : 'warning',
    });
  }

  if (milestone.breakEvenOrganizationCount < 2) {
    alerts.push({
      metricName: 'break_even_organization_count',
      currentValue: milestone.breakEvenOrganizationCount,
      threshold: 2,
      organizationId: 'platform',
      severity: milestone.breakEvenOrganizationCount < 1 ? 'critical' : 'warning',
    });
  }

  if (milestone.memoryBankUsage < 100) {
    alerts.push({
      metricName: 'memory_bank_usage',
      currentValue: milestone.memoryBankUsage,
      threshold: 100,
      organizationId: 'platform',
      severity: milestone.memoryBankUsage < 50 ? 'critical' : 'warning',
    });
  }

  if (milestone.humanInterventionRate > 1) {
    alerts.push({
      metricName: 'milestone_human_intervention_rate',
      currentValue: milestone.humanInterventionRate,
      threshold: 1,
      organizationId: 'platform',
      severity: milestone.humanInterventionRate > 2 ? 'critical' : 'warning',
    });
  }

  return alerts;
}

// ---- Milestone async service functions ----

export async function getActiveOrganizationCount(): Promise<number> {
  const supabase = await getWorkflowDbClientOrServer();
  const { data, error } = await supabase
    .from('organizations')
    .select('id')
    .eq('status', 'active');

  if (error) {
    throw new Error(`Failed to fetch active organizations: ${error.message}`);
  }

  return (data ?? []).length;
}

export async function getEmployeesPerOrganization(): Promise<OrgEmployeeCount[]> {
  const supabase = await getWorkflowDbClientOrServer();
  const { data: orgs, error: orgsError } = await supabase
    .from('organizations')
    .select('id')
    .eq('status', 'active');

  if (orgsError) {
    throw new Error(`Failed to fetch organizations: ${orgsError.message}`);
  }

  const results: OrgEmployeeCount[] = [];

  for (const org of (orgs ?? []) as Record<string, unknown>[]) {
    const orgId = org.id as string;
    const { data: employees, error: empError } = await supabase
      .from('ai_employees')
      .select('id')
      .eq('organization_id', orgId)
      .eq('status', 'active');

    if (empError) {
      throw new Error(`Failed to fetch employees for org ${orgId}: ${empError.message}`);
    }

    const employeeCount = (employees ?? []).length;
    results.push({
      orgId,
      employeeCount,
      meetsTarget: isWithinEmployeeRange(employeeCount, 3, 5),
    });
  }

  return results;
}

export async function getMonthlyCompletedWorkflows(): Promise<number> {
  const supabase = await getWorkflowDbClientOrServer();
  const now = new Date();
  const oneMonthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  const { data, error } = await supabase
    .from('metric_snapshots')
    .select('value')
    .eq('metric_name', 'workflow_completed')
    .gte('recorded_at', oneMonthAgo.toISOString())
    .lte('recorded_at', now.toISOString());

  if (error) {
    throw new Error(`Failed to fetch monthly completed workflows: ${error.message}`);
  }

  return ((data ?? []) as Record<string, unknown>[]).reduce(
    (sum, row) => sum + Number(row.value),
    0,
  );
}

export async function getTotalWorkflowOutputs(): Promise<number> {
  const supabase = await getWorkflowDbClientOrServer();
  const now = new Date();
  const oneMonthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  const { data, error } = await supabase
    .from('metric_snapshots')
    .select('value')
    .eq('metric_name', 'workflow_outputs')
    .gte('recorded_at', oneMonthAgo.toISOString())
    .lte('recorded_at', now.toISOString());

  if (error) {
    throw new Error(`Failed to fetch total workflow outputs: ${error.message}`);
  }

  return ((data ?? []) as Record<string, unknown>[]).reduce(
    (sum, row) => sum + Number(row.value),
    0,
  );
}

export async function getBreakEvenOrganizationCount(): Promise<number> {
  const supabase = await getWorkflowDbClientOrServer();
  const { data: orgs, error: orgsError } = await supabase
    .from('organizations')
    .select('id')
    .eq('status', 'active');

  if (orgsError) {
    throw new Error(`Failed to fetch organizations: ${orgsError.message}`);
  }

  let breakEvenCount = 0;

  for (const org of (orgs ?? []) as Record<string, unknown>[]) {
    const orgId = org.id as string;
    const coverage = await getRevenueCoverage(orgId);
    // Break-even: external revenue covers AI dividends (ratio >= 1.0)
    if (coverage.ratio >= 1.0 || coverage.ratio === Infinity) {
      breakEvenCount++;
    }
  }

  return breakEvenCount;
}

export async function getMemoryBankUsage(): Promise<number> {
  const supabase = await getWorkflowDbClientOrServer();
  const { data, error } = await supabase
    .from('memory_operations')
    .select('id');

  if (error) {
    throw new Error(`Failed to fetch memory bank usage: ${error.message}`);
  }

  return (data ?? []).length;
}

export async function getMilestoneData(): Promise<MilestoneData> {
  const supabase = await getWorkflowDbClientOrServer();
  const activeOrganizationCount = await getActiveOrganizationCount();
  const employeesPerOrganization = await getEmployeesPerOrganization();
  const monthlyCompletedWorkflows = await getMonthlyCompletedWorkflows();
  const totalWorkflowOutputs = await getTotalWorkflowOutputs();
  const breakEvenOrganizationCount = await getBreakEvenOrganizationCount();
  const memoryBankUsage = await getMemoryBankUsage();

  // Calculate average human intervention rate across all active orgs
  const { data: orgs, error: orgsError } = await supabase
    .from('organizations')
    .select('id')
    .eq('status', 'active');

  if (orgsError) {
    throw new Error(`Failed to fetch organizations: ${orgsError.message}`);
  }

  const orgList = (orgs ?? []) as Record<string, unknown>[];
  let totalRate = 0;
  for (const org of orgList) {
    const intervention = await getHumanInterventionFrequency(org.id as string);
    totalRate += intervention.ratePerWeek;
  }
  const humanInterventionRate = orgList.length > 0 ? totalRate / orgList.length : 0;

  return {
    activeOrganizationCount,
    employeesPerOrganization,
    monthlyCompletedWorkflows,
    totalWorkflowOutputs,
    breakEvenOrganizationCount,
    memoryBankUsage,
    humanInterventionRate,
  };
}

// ---- Supabase Realtime: subscribe to dashboard updates ----

export async function subscribeToDashboardUpdates(
  callback: (payload: unknown) => void,
): Promise<{ unsubscribe: () => void }> {
  const supabase = await getWorkflowDbClientOrServer();
  const channel = supabase
    .channel('metric-snapshots-changes')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'metric_snapshots' },
      (payload) => {
        callback(payload);
      },
    )
    .subscribe();

  return {
    unsubscribe: () => {
      supabase.removeChannel(channel);
    },
  };
}
