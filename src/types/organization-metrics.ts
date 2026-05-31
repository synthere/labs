export interface OrganizationDashboardMetrics {
  orgId: string;
  activityScore: number;         // 0-100, one decimal
  taskDiversityIndex: number;    // 0-1 ratio
  governanceClosureRate: number; // 0-1 ratio
  autoRecoveryRate: number; // 0-1 ratio
  escalationRate: number; // 0-1 ratio
  executionFidelityRate: number; // 0-1 ratio
  replanTriggerCount: number;
  meanRecoveryTimeMs: number;
}

export interface OrganizationMetricsResponse {
  metrics: OrganizationDashboardMetrics[];
  /** ISO timestamps when a metrics snapshot row exists for each org (for activity timelines). */
  snapshotUpdatedAtByOrgId?: Record<string, string>;
}
