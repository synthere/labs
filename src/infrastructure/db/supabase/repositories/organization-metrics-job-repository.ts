import { getWorkflowDbClientOrServer } from '@/lib/supabase/workflow-db-context';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { OrganizationMetricsJob } from '@/types/organization-metrics-job';

type SupabaseClientFactory = () => Promise<SupabaseClient>;

function mapJobRow(row: Record<string, unknown>): OrganizationMetricsJob {
  return {
    id: row.id as string,
    organizationId: row.organization_id as string,
    requestedByUserId: row.requested_by_user_id as string,
    status: row.status as OrganizationMetricsJob['status'],
    attemptCount: Number(row.attempt_count ?? 0),
    maxAttempts: Number(row.max_attempts ?? 0),
    lastError: (row.last_error as string | null) ?? undefined,
    queuedAt: row.queued_at as string,
    startedAt: (row.started_at as string | null) ?? undefined,
    finishedAt: (row.finished_at as string | null) ?? undefined,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}

export class OrganizationMetricsJobRepository {
  constructor(
    private readonly clientFactory: SupabaseClientFactory = async () => getWorkflowDbClientOrServer(),
  ) {}

  private async getClient(): Promise<SupabaseClient> {
    return this.clientFactory();
  }

  async createQueuedJob(input: {
    organizationId: string;
    requestedByUserId: string;
    maxAttempts?: number;
  }): Promise<OrganizationMetricsJob> {
    const supabase = await this.getClient();
    const now = new Date().toISOString();
    const { data, error } = await supabase
      .from('organization_metrics_jobs')
      .insert({
        organization_id: input.organizationId,
        requested_by_user_id: input.requestedByUserId,
        status: 'queued',
        attempt_count: 0,
        max_attempts: input.maxAttempts ?? 5,
        queued_at: now,
        created_at: now,
        updated_at: now,
      })
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(`Failed to create organization metrics job: ${error?.message ?? 'insert failed'}`);
    }

    return mapJobRow(data as Record<string, unknown>);
  }

  async hasQueuedOrRunningJob(organizationId: string): Promise<boolean> {
    const supabase = await this.getClient();
    const { data, error } = await supabase
      .from('organization_metrics_jobs')
      .select('id')
      .eq('organization_id', organizationId)
      .in('status', ['queued', 'running'])
      .limit(1);

    if (error) {
      throw new Error(`Failed to check organization metrics job status: ${error.message}`);
    }
    return (data ?? []).length > 0;
  }

  /**
   * Single round-trip: org ids that already have a queued or running metrics job.
   */
  async listOrganizationIdsWithPendingJobs(organizationIds: string[]): Promise<Set<string>> {
    const pending = new Set<string>();
    if (organizationIds.length === 0) {
      return pending;
    }
    const supabase = await this.getClient();
    const { data, error } = await supabase
      .from('organization_metrics_jobs')
      .select('organization_id')
      .in('organization_id', organizationIds)
      .in('status', ['queued', 'running']);

    if (error) {
      throw new Error(`Failed to list pending organization metrics jobs: ${error.message}`);
    }
    for (const row of data ?? []) {
      const rec = row as { organization_id?: string };
      if (rec.organization_id) {
        pending.add(rec.organization_id);
      }
    }
    return pending;
  }

  /**
   * Best-effort batch enqueue: tries one multi-row insert, then per-row on failure (e.g. partial RLS).
   * Never throws; returns how many jobs were created.
   */
  async createQueuedJobsForOrganizationsSafe(
    inputs: Array<{ organizationId: string; requestedByUserId: string; maxAttempts?: number }>,
  ): Promise<number> {
    if (inputs.length === 0) {
      return 0;
    }
    try {
      const supabase = await this.getClient();
      const now = new Date().toISOString();
      const rows = inputs.map((input) => ({
        organization_id: input.organizationId,
        requested_by_user_id: input.requestedByUserId,
        status: 'queued' as const,
        attempt_count: 0,
        max_attempts: input.maxAttempts ?? 5,
        queued_at: now,
        created_at: now,
        updated_at: now,
      }));
      const { error } = await supabase.from('organization_metrics_jobs').insert(rows);
      if (!error) {
        return inputs.length;
      }
    } catch {
      // fall through to per-row
    }
    let created = 0;
    for (const input of inputs) {
      try {
        await this.createQueuedJob(input);
        created += 1;
      } catch {
        // RLS or duplicate — same as legacy safeEnqueue
      }
    }
    return created;
  }

  async claimNextQueuedJob(): Promise<OrganizationMetricsJob | null> {
    const supabase = await this.getClient();
    const { data, error } = await supabase.rpc('claim_next_organization_metrics_job');

    if (error) {
      throw new Error(`Failed to claim organization metrics job: ${error.message}`);
    }
    if (!data) {
      return null;
    }
    const row = Array.isArray(data) ? data[0] : data;
    if (!row) {
      return null;
    }
    return mapJobRow(row as Record<string, unknown>);
  }

  async getById(jobId: string): Promise<OrganizationMetricsJob | null> {
    const supabase = await this.getClient();
    const { data, error } = await supabase
      .from('organization_metrics_jobs')
      .select('*')
      .eq('id', jobId)
      .maybeSingle();
    if (error) {
      throw new Error(`Failed to fetch organization metrics job: ${error.message}`);
    }
    return data ? mapJobRow(data as Record<string, unknown>) : null;
  }

  async markSucceeded(jobId: string): Promise<OrganizationMetricsJob> {
    const supabase = await this.getClient();
    const now = new Date().toISOString();
    const { data, error } = await supabase
      .from('organization_metrics_jobs')
      .update({
        status: 'succeeded',
        last_error: null,
        finished_at: now,
        updated_at: now,
      })
      .eq('id', jobId)
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(`Failed to mark organization metrics job as succeeded: ${error?.message ?? 'update failed'}`);
    }
    return mapJobRow(data as Record<string, unknown>);
  }

  async markFailed(jobId: string, lastError: string): Promise<OrganizationMetricsJob> {
    const supabase = await this.getClient();
    const now = new Date().toISOString();
    const { data, error } = await supabase
      .from('organization_metrics_jobs')
      .update({
        status: 'failed',
        last_error: lastError,
        finished_at: now,
        updated_at: now,
      })
      .eq('id', jobId)
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(`Failed to mark organization metrics job as failed: ${error?.message ?? 'update failed'}`);
    }
    return mapJobRow(data as Record<string, unknown>);
  }
}
