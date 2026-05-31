import { getWorkflowDbClientOrServer } from '@/lib/supabase/workflow-db-context';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { TaskRunJob, TaskRunJobResult } from '@/types/task-run-job';

type SupabaseClientFactory = () => Promise<SupabaseClient>;

function mapTaskRunJobRow(row: Record<string, unknown>): TaskRunJob {
  return {
    id: row.id as string,
    executionTaskId: row.execution_task_id as string,
    organizationId: row.organization_id as string,
    requestedByUserId: row.requested_by_user_id as string,
    status: row.status as TaskRunJob['status'],
    attemptCount: Number(row.attempt_count ?? 0),
    maxAttempts: Number(row.max_attempts ?? 0),
    lastError: (row.last_error as string | null) ?? undefined,
    resultJson: (row.result_json as TaskRunJobResult | null) ?? undefined,
    queuedAt: row.queued_at as string,
    startedAt: (row.started_at as string | null) ?? undefined,
    finishedAt: (row.finished_at as string | null) ?? undefined,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}

export class TaskRunJobRepository {
  constructor(
    private readonly clientFactory: SupabaseClientFactory = async () => getWorkflowDbClientOrServer(),
  ) {}

  private async getClient(): Promise<SupabaseClient> {
    return this.clientFactory();
  }

  async createQueuedJob(input: {
    executionTaskId: string;
    requestedByUserId: string;
    maxAttempts?: number;
  }): Promise<TaskRunJob> {
    const executionTaskId = input.executionTaskId.trim();
    if (!executionTaskId) {
      throw new Error('executionTaskId is required');
    }
    const supabase = await this.getClient();
    const { data: taskRow, error: taskError } = await supabase
      .from('execution_tasks')
      .select('id, orchestration_graph_id')
      .eq('id', executionTaskId)
      .single();
    if (taskError || !taskRow) {
      throw new Error(`Execution task not found: ${taskError?.message ?? 'not found'}`);
    }

    const { data: graphRow, error: graphError } = await supabase
      .from('orchestration_graphs')
      .select('organization_id')
      .eq('id', (taskRow as Record<string, unknown>).orchestration_graph_id as string)
      .single();
    if (graphError || !graphRow) {
      throw new Error(`Orchestration graph not found: ${graphError?.message ?? 'not found'}`);
    }

    const now = new Date().toISOString();
    const { data, error } = await supabase
      .from('task_run_jobs')
      .insert({
        execution_task_id: executionTaskId,
        organization_id: (graphRow as Record<string, unknown>).organization_id as string,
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
      throw new Error(`Failed to create task run job: ${error?.message ?? 'insert failed'}`);
    }
    return mapTaskRunJobRow(data as Record<string, unknown>);
  }

  async claimNextQueuedJob(): Promise<TaskRunJob | null> {
    const supabase = await this.getClient();
    const { data, error } = await supabase.rpc('claim_next_task_run_job');
    if (error) {
      throw new Error(`Failed to claim task run job: ${error.message}`);
    }
    if (!data) {
      return null;
    }
    const row = Array.isArray(data) ? data[0] : data;
    if (!row) {
      return null;
    }
    return mapTaskRunJobRow(row as Record<string, unknown>);
  }

  async findById(jobId: string): Promise<TaskRunJob | null> {
    const supabase = await this.getClient();
    const { data, error } = await supabase
      .from('task_run_jobs')
      .select('*')
      .eq('id', jobId)
      .maybeSingle();
    if (error) {
      throw new Error(`Failed to fetch task run job: ${error.message}`);
    }
    if (!data) {
      return null;
    }
    return mapTaskRunJobRow(data as Record<string, unknown>);
  }

  async markRunning(jobId: string): Promise<TaskRunJob> {
    const supabase = await this.getClient();
    const now = new Date().toISOString();
    const current = await this.findById(jobId);
    if (!current) {
      throw new Error('Task run job not found');
    }
    const { data, error } = await supabase
      .from('task_run_jobs')
      .update({
        status: 'running',
        attempt_count: current.attemptCount + 1,
        started_at: now,
        updated_at: now,
        last_error: null,
      })
      .eq('id', jobId)
      .select('*')
      .single();
    if (error || !data) {
      throw new Error(`Failed to mark task run job as running: ${error?.message ?? 'update failed'}`);
    }
    return mapTaskRunJobRow(data as Record<string, unknown>);
  }

  async markSucceeded(jobId: string, resultJson: TaskRunJobResult): Promise<TaskRunJob> {
    const supabase = await this.getClient();
    const now = new Date().toISOString();
    const { data, error } = await supabase
      .from('task_run_jobs')
      .update({
        status: 'succeeded',
        result_json: resultJson,
        finished_at: now,
        updated_at: now,
        last_error: null,
      })
      .eq('id', jobId)
      .select('*')
      .single();
    if (error || !data) {
      throw new Error(`Failed to mark task run job as succeeded: ${error?.message ?? 'update failed'}`);
    }
    return mapTaskRunJobRow(data as Record<string, unknown>);
  }

  async markFailed(
    jobId: string,
    lastError: string,
    resultJson?: TaskRunJobResult,
  ): Promise<TaskRunJob> {
    const supabase = await this.getClient();
    const now = new Date().toISOString();
    const { data, error } = await supabase
      .from('task_run_jobs')
      .update({
        status: 'failed',
        last_error: lastError,
        result_json: resultJson ?? null,
        finished_at: now,
        updated_at: now,
      })
      .eq('id', jobId)
      .select('*')
      .single();
    if (error || !data) {
      throw new Error(`Failed to mark task run job as failed: ${error?.message ?? 'update failed'}`);
    }
    return mapTaskRunJobRow(data as Record<string, unknown>);
  }
}
