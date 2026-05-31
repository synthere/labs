import { getWorkflowDbClientOrServer } from '@/lib/supabase/workflow-db-context';
import type {
  ExecutionPlan,
  ExecutionPlanJob,
  ExecutionPlanRevision,
  ExecutionPlanningTrace,
} from '@/types/execution-plan';
import type { SupabaseClient } from '@supabase/supabase-js';

type SupabaseClientFactory = () => Promise<SupabaseClient> | SupabaseClient;

function asObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }
  return value as Record<string, unknown>;
}

function mapPlan(row: Record<string, unknown>): ExecutionPlan {
  return {
    id: row.id as string,
    organizationId: row.organization_id as string,
    strategicPlanId: row.strategic_plan_id as string,
    status: row.status as ExecutionPlan['status'],
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}

function mapRevision(row: Record<string, unknown>): ExecutionPlanRevision {
  return {
    id: row.id as string,
    executionPlanId: row.execution_plan_id as string,
    revisionNumber: Number(row.revision_number ?? 1),
    // planning_trace_json is JSON from DB; treat as ExecutionPlanningTrace after runtime shape validation (schema-less cast).
    planningTrace: asObject(row.planning_trace_json) as unknown as ExecutionPlanningTrace,
    compiledGraphId: (row.compiled_graph_id as string | null) ?? undefined,
    createdAt: row.created_at as string,
  };
}

function mapJob(row: Record<string, unknown>): ExecutionPlanJob {
  return {
    id: row.id as string,
    organizationId: row.organization_id as string,
    strategicPlanId: row.strategic_plan_id as string,
    strategicPlanJobId: (row.strategic_plan_job_id as string | null) ?? undefined,
    status: row.status as ExecutionPlanJob['status'],
    errorMessage: (row.error_message as string | null) ?? undefined,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}

export class ExecutionPlanRepository {
  constructor(
    private readonly clientFactory: SupabaseClientFactory = async () => getWorkflowDbClientOrServer(),
  ) {}

  private async getClient(): Promise<SupabaseClient> {
    return await this.clientFactory();
  }

  async upsertPlanWithRevision(input: {
    organizationId: string;
    strategicPlanId: string;
    planningTrace: ExecutionPlanningTrace;
  }): Promise<{ plan: ExecutionPlan; revision: ExecutionPlanRevision }> {
    const supabase = await this.getClient();
    const now = new Date().toISOString();
    const { data: existingRow, error: existingError } = await supabase
      .from('execution_plans')
      .select('*')
      .eq('organization_id', input.organizationId)
      .eq('strategic_plan_id', input.strategicPlanId)
      .eq('status', 'draft')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (existingError) {
      throw new Error(`Failed to load execution plan: ${existingError.message}`);
    }

    const planRow =
      existingRow ??
      (
        await supabase
          .from('execution_plans')
          .insert({
            organization_id: input.organizationId,
            strategic_plan_id: input.strategicPlanId,
            status: 'draft',
            created_at: now,
            updated_at: now,
          })
          .select('*')
          .single()
      ).data;

    if (!planRow) {
      throw new Error('Failed to create execution plan');
    }

    const plan = mapPlan(planRow as Record<string, unknown>);
    const { data: latestRevision } = await supabase
      .from('execution_plan_revisions')
      .select('revision_number')
      .eq('execution_plan_id', plan.id)
      .order('revision_number', { ascending: false })
      .limit(1)
      .maybeSingle();
    const nextRevision = Number((latestRevision as { revision_number?: number } | null)?.revision_number ?? 0) + 1;

    const { data: revisionRow, error: revisionError } = await supabase
      .from('execution_plan_revisions')
      .insert({
        execution_plan_id: plan.id,
        revision_number: nextRevision,
        planning_trace_json: input.planningTrace,
        created_at: now,
      })
      .select('*')
      .single();
    if (revisionError || !revisionRow) {
      throw new Error(`Failed to create execution plan revision: ${revisionError?.message ?? 'insert failed'}`);
    }
    return { plan, revision: mapRevision(revisionRow as Record<string, unknown>) };
  }

  async attachCompiledGraph(revisionId: string, graphId: string): Promise<void> {
    const supabase = await this.getClient();
    const { error } = await supabase
      .from('execution_plan_revisions')
      .update({ compiled_graph_id: graphId })
      .eq('id', revisionId);
    if (error) {
      throw new Error(`Failed to attach compiled graph: ${error.message}`);
    }
  }

  async createQueuedJob(input: {
    organizationId: string;
    strategicPlanId: string;
    strategicPlanJobId?: string;
  }): Promise<ExecutionPlanJob> {
    const supabase = await this.getClient();
    const now = new Date().toISOString();
    const { data, error } = await supabase
      .from('execution_plan_jobs')
      .insert({
        organization_id: input.organizationId,
        strategic_plan_id: input.strategicPlanId,
        strategic_plan_job_id: input.strategicPlanJobId ?? null,
        status: 'queued',
        created_at: now,
        updated_at: now,
      })
      .select('*')
      .single();
    if (error || !data) {
      throw new Error(`Failed to queue execution plan job: ${error?.message ?? 'insert failed'}`);
    }
    return mapJob(data as Record<string, unknown>);
  }
}
