import type { OrganizationDashboardMetrics } from '@/types/organization-metrics';
import type { OrganizationMetricsSnapshot } from '@/types/organization-metrics-snapshot';

export function emptyOrganizationDashboardMetrics(orgId: string): OrganizationDashboardMetrics {
  return {
    orgId,
    activityScore: 0,
    taskDiversityIndex: 0,
    governanceClosureRate: 0,
    autoRecoveryRate: 0,
    escalationRate: 0,
    executionFidelityRate: 0,
    replanTriggerCount: 0,
    meanRecoveryTimeMs: 0,
  };
}

export function mapMetricsToRow(metrics: OrganizationDashboardMetrics): Record<string, unknown> {
  return {
    organization_id: metrics.orgId,
    activity_score: metrics.activityScore,
    task_diversity_index: metrics.taskDiversityIndex,
    governance_closure_rate: metrics.governanceClosureRate,
    updated_at: new Date().toISOString(),
  };
}

export function mapRowToOrganizationMetricsSnapshot(row: Record<string, unknown>): OrganizationMetricsSnapshot {
  return {
    organizationId: row.organization_id as string,
    metrics: {
      orgId: row.organization_id as string,
      activityScore: Number(row.activity_score ?? 0),
      taskDiversityIndex: Number(row.task_diversity_index ?? 0),
      governanceClosureRate: Number(row.governance_closure_rate ?? 0),
      autoRecoveryRate: Number(row.auto_recovery_rate ?? 0),
      escalationRate: Number(row.escalation_rate ?? 0),
      executionFidelityRate: Number(row.execution_fidelity_rate ?? 0),
      replanTriggerCount: Number(row.replan_trigger_count ?? 0),
      meanRecoveryTimeMs: Number(row.mean_recovery_time_ms ?? 0),
    },
    updatedAt: row.updated_at as string,
  };
}

/** Snapshot row age in ms; non-finite dates yield NaN. */
export function snapshotRowAgeMs(updatedAt: string): number {
  return Date.now() - new Date(updatedAt).getTime();
}

export const ORG_METRICS_STALE_AFTER_MS = 2 * 60 * 1000;
