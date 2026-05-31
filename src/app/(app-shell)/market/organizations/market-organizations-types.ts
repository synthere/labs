import type { OrganizationMetricsResponse } from '@/types/organization-metrics';

export type MarketOrganizationRow = {
  id: string;
  name: string;
  status: 'active' | 'inactive';
  created_at: string;
};

export type MarketOrganizationsInitialPayload = {
  organizations: MarketOrganizationRow[];
  metricsResponse: OrganizationMetricsResponse;
};
