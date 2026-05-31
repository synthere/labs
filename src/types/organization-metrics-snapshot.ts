import type { OrganizationDashboardMetrics } from '@/types/organization-metrics';

export interface OrganizationMetricsSnapshot {
  organizationId: string;
  metrics: OrganizationDashboardMetrics;
  updatedAt: string;
}
