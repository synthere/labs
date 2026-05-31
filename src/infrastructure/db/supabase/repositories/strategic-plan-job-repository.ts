import { getWorkflowDbClientOrServer } from '@/lib/supabase/workflow-db-context';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { StrategicPlanJob } from '@/types/strategic-plan-job';

type SupabaseClientFactory = () => Promise<SupabaseClient>;

function mapStrategicPlanJobRow(row: Record<string, unknown>): StrategicPlanJob {
  const outputLocaleRaw = row.output_locale as string | null | undefined;
  return {
    id: row.id as string,
    organizationId: row.organization_id as string,
    requestedByUserId: row.requested_by_user_id as string,
    planningHorizon: (row.planning_horizon as string | null) ?? '30d',
    outputLocale:
      outputLocaleRaw && outputLocaleRaw.trim() !== '' ? outputLocaleRaw.trim() : 'en',
    generatedByEmployeeId: (row.generated_by_employee_id as string | null) ?? undefined,
    status: row.status as StrategicPlanJob['status'],
    attemptCount: Number(row.attempt_count ?? 0),
    maxAttempts: Number(row.max_attempts ?? 0),
    lastError: (row.last_error as string | null) ?? undefined,
    strategicPlanId: (row.strategic_plan_id as string | null) ?? undefined,
    queuedAt: row.queued_at as string,
    startedAt: (row.started_at as string | null) ?? undefined,
    finishedAt: (row.finished_at as string | null) ?? undefined,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}

export class StrategicPlanJobRepository {
  constructor(
    private readonly clientFactory: SupabaseClientFactory = async () => getWorkflowDbClientOrServer(),
  ) {}

  private async getClient(): Promise<SupabaseClient> {
    return this.clientFactory();
  }

  async createQueuedJob(input: {
    organizationId: string;
    requestedByUserId: string;
    planningHorizon: string;
    outputLocale?: string;
    generatedByEmployeeId?: string | null;
    maxAttempts?: number;
  }): Promise<StrategicPlanJob> {
    const supabase = await this.getClient();
    const now = new Date().toISOString();
    const outputLocale =
      input.outputLocale && input.outputLocale.trim() !== '' ? input.outputLocale.trim() : 'en';
    const { data, error } = await supabase
      .from('strategic_plan_jobs')
      .insert({
        organization_id: input.organizationId,
        requested_by_user_id: input.requestedByUserId,
        planning_horizon: input.planningHorizon,
        output_locale: outputLocale,
        generated_by_employee_id: input.generatedByEmployeeId ?? null,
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
      throw new Error(`Failed to create strategic plan job: ${error?.message ?? 'insert failed'}`);
    }

    return mapStrategicPlanJobRow(data as Record<string, unknown>);
  }

  async claimNextQueuedJob(): Promise<StrategicPlanJob | null> {
    const supabase = await this.getClient();
    const { data, error } = await supabase.rpc('claim_next_strategic_plan_job');
    if (error) {
      throw new Error(`Failed to claim strategic plan job: ${error.message}`);
    }
    if (!data) {
      return null;
    }
    const row = Array.isArray(data) ? data[0] : data;
    if (!row) {
      return null;
    }
    return mapStrategicPlanJobRow(row as Record<string, unknown>);
  }

  async findById(jobId: string): Promise<StrategicPlanJob | null> {
    const supabase = await this.getClient();
    const { data, error } = await supabase
      .from('strategic_plan_jobs')
      .select('*')
      .eq('id', jobId)
      .maybeSingle();
    if (error) {
      throw new Error(`Failed to fetch strategic plan job: ${error.message}`);
    }
    return data ? mapStrategicPlanJobRow(data as Record<string, unknown>) : null;
  }

  async findActiveJobForOrganization(organizationId: string): Promise<StrategicPlanJob | null> {
    const supabase = await this.getClient();
    const { data, error } = await supabase
      .from('strategic_plan_jobs')
      .select('*')
      .eq('organization_id', organizationId)
      .in('status', ['queued', 'running'])
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) {
      throw new Error(`Failed to fetch active strategic plan job: ${error.message}`);
    }
    return data ? mapStrategicPlanJobRow(data as Record<string, unknown>) : null;
  }

  async markSucceeded(jobId: string, strategicPlanId: string): Promise<StrategicPlanJob> {
    const supabase = await this.getClient();
    const now = new Date().toISOString();
    const { data, error } = await supabase
      .from('strategic_plan_jobs')
      .update({
        status: 'succeeded',
        strategic_plan_id: strategicPlanId,
        last_error: null,
        finished_at: now,
        updated_at: now,
      })
      .eq('id', jobId)
      .select('*')
      .single();
    if (error || !data) {
      throw new Error(`Failed to mark strategic plan job as succeeded: ${error?.message ?? 'update failed'}`);
    }
    return mapStrategicPlanJobRow(data as Record<string, unknown>);
  }

  async markFailed(jobId: string, lastError: string): Promise<StrategicPlanJob> {
    const supabase = await this.getClient();
    const now = new Date().toISOString();
    const { data, error } = await supabase
      .from('strategic_plan_jobs')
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
      throw new Error(`Failed to mark strategic plan job as failed: ${error?.message ?? 'update failed'}`);
    }
    return mapStrategicPlanJobRow(data as Record<string, unknown>);
  }
}
