import { getWorkflowDbClientOrServer } from '@/lib/supabase/workflow-db-context';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { OrchestrationGraphJob } from '@/types/orchestration-graph-job';

type SupabaseClientFactory = () => Promise<SupabaseClient>;

function mapRow(row: Record<string, unknown>): OrchestrationGraphJob {
  return {
    id: row.id as string,
    organizationId: row.organization_id as string,
    requestedByUserId: row.requested_by_user_id as string,
    status: row.status as OrchestrationGraphJob['status'],
    attemptCount: Number(row.attempt_count ?? 0),
    maxAttempts: Number(row.max_attempts ?? 0),
    lastError: (row.last_error as string | null) ?? undefined,
    orchestrationGraphId: (row.orchestration_graph_id as string | null) ?? undefined,
    queuedAt: row.queued_at as string,
    startedAt: (row.started_at as string | null) ?? undefined,
    finishedAt: (row.finished_at as string | null) ?? undefined,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}

export class OrchestrationGraphJobRepository {
  constructor(
    private readonly clientFactory: SupabaseClientFactory = async () => getWorkflowDbClientOrServer(),
  ) {}

  private async getClient(): Promise<SupabaseClient> {
    return this.clientFactory();
  }

  /**
   * 同一组织在 queued/running 时视为「已有活跃任务」，用于避免重复入队。
   */
  async findActiveJobForOrganization(organizationId: string): Promise<OrchestrationGraphJob | null> {
    const supabase = await this.getClient();
    const { data, error } = await supabase
      .from('orchestration_graph_jobs')
      .select('*')
      .eq('organization_id', organizationId.trim())
      .in('status', ['queued', 'running'])
      .order('queued_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      throw new Error(`Failed to load active orchestration graph job: ${error.message}`);
    }
    if (!data) {
      return null;
    }
    return mapRow(data as Record<string, unknown>);
  }

  /**
   * 若无活跃 job 则插入；否则返回已有 queued/running 行。`force: true` 时始终插入新行。
   */
  async enqueueOrchestrationGraphJob(input: {
    organizationId: string;
    requestedByUserId: string;
    maxAttempts?: number;
    force?: boolean;
  }): Promise<{ job: OrchestrationGraphJob; created: boolean }> {
    if (!input.force) {
      const existing = await this.findActiveJobForOrganization(input.organizationId);
      if (existing) {
        return { job: existing, created: false };
      }
    }
    const job = await this.createQueuedJob({
      organizationId: input.organizationId,
      requestedByUserId: input.requestedByUserId,
      maxAttempts: input.maxAttempts,
    });
    return { job, created: true };
  }

  async createQueuedJob(input: {
    organizationId: string;
    requestedByUserId: string;
    maxAttempts?: number;
  }): Promise<OrchestrationGraphJob> {
    const supabase = await this.getClient();
    const now = new Date().toISOString();
    const { data, error } = await supabase
      .from('orchestration_graph_jobs')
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
      throw new Error(`Failed to create orchestration graph job: ${error?.message ?? 'insert failed'}`);
    }

    return mapRow(data as Record<string, unknown>);
  }

  async claimNextQueuedJob(): Promise<OrchestrationGraphJob | null> {
    const supabase = await this.getClient();
    const { data, error } = await supabase.rpc('claim_next_orchestration_graph_job');
    if (error) {
      throw new Error(`Failed to claim orchestration graph job: ${error.message}`);
    }
    if (!data) {
      return null;
    }
    const row = Array.isArray(data) ? data[0] : data;
    if (!row) {
      return null;
    }
    return mapRow(row as Record<string, unknown>);
  }

  async markSucceeded(jobId: string, orchestrationGraphId: string): Promise<OrchestrationGraphJob> {
    const supabase = await this.getClient();
    const now = new Date().toISOString();
    const { data, error } = await supabase
      .from('orchestration_graph_jobs')
      .update({
        status: 'succeeded',
        orchestration_graph_id: orchestrationGraphId,
        last_error: null,
        finished_at: now,
        updated_at: now,
      })
      .eq('id', jobId)
      .select('*')
      .single();
    if (error || !data) {
      throw new Error(`Failed to mark orchestration graph job as succeeded: ${error?.message ?? 'update failed'}`);
    }
    return mapRow(data as Record<string, unknown>);
  }

  async markFailed(jobId: string, lastError: string): Promise<OrchestrationGraphJob> {
    const supabase = await this.getClient();
    const now = new Date().toISOString();
    const { data, error } = await supabase
      .from('orchestration_graph_jobs')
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
      throw new Error(`Failed to mark orchestration graph job as failed: ${error?.message ?? 'update failed'}`);
    }
    return mapRow(data as Record<string, unknown>);
  }
}
