import { getWorkflowDbClientOrServer } from '@/lib/supabase/workflow-db-context';
import { mapMetricsToRow, mapRowToOrganizationMetricsSnapshot } from '@/lib/organization-metrics/map-snapshot-row';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { OrganizationDashboardMetrics } from '@/types/organization-metrics';
import type { OrganizationMetricsSnapshot } from '@/types/organization-metrics-snapshot';

type SupabaseClientFactory = () => Promise<SupabaseClient>;

export class OrganizationMetricsSnapshotRepository {
  constructor(
    private readonly clientFactory: SupabaseClientFactory = async () => getWorkflowDbClientOrServer(),
  ) {}

  private async getClient(): Promise<SupabaseClient> {
    return this.clientFactory();
  }

  async listByOrganizationIds(organizationIds: string[]): Promise<OrganizationMetricsSnapshot[]> {
    if (organizationIds.length === 0) {
      return [];
    }
    const supabase = await this.getClient();
    const { data, error } = await supabase
      .from('organization_metrics_snapshots')
      .select('*')
      .in('organization_id', organizationIds);

    if (error) {
      throw new Error(`Failed to fetch organization metrics snapshots: ${error.message}`);
    }

    return ((data ?? []) as Record<string, unknown>[]).map(mapRowToOrganizationMetricsSnapshot);
  }

  async upsertSnapshot(metrics: OrganizationDashboardMetrics): Promise<void> {
    const supabase = await this.getClient();
    const { error } = await supabase
      .from('organization_metrics_snapshots')
      .upsert(mapMetricsToRow(metrics), { onConflict: 'organization_id' });

    if (error) {
      throw new Error(`Failed to upsert organization metrics snapshot: ${error.message}`);
    }
  }
}
