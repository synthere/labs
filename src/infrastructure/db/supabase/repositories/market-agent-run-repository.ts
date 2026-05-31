import { getWorkflowDbClientOrServer } from '@/lib/supabase/workflow-db-context';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { TentacleRunInput } from '@/types/employee-agent';
import type { PhaseKind } from '@/types/workflow-phase';

export type MarketAgentRunRow = {
  id: string;
  ownerUserId: string;
  marketAgentProfileId?: string | null;
  employeeId: string;
  executionTaskId: string;
  originTaskRunJobId?: string;
  resumeTaskRunJobId?: string;
  stepKind: PhaseKind;
  /** 开放字符串，允许空 */
  phaseDetail: string;
  status: 'pending' | 'completed' | 'failed' | 'expired';
  inputJson: Record<string, unknown>;
  resultJson?: Record<string, unknown> | null;
  errorMessage?: string | null;
  deadlineAt?: string | null;
  createdAt: string;
  updatedAt: string;
  nervesTraceId?: string;
};

function mapRow(row: Record<string, unknown>): MarketAgentRunRow {
  const inputJson = (row.input_json as Record<string, unknown>) ?? {};
  return {
    id: row.id as string,
    ownerUserId: row.owner_user_id as string,
    marketAgentProfileId: (row.market_agent_profile_id as string | null) ?? null,
    employeeId: row.employee_id as string,
    executionTaskId: row.execution_task_id as string,
    originTaskRunJobId:
      typeof row.origin_task_run_job_id === 'string' ? (row.origin_task_run_job_id as string) : undefined,
    resumeTaskRunJobId:
      typeof row.resume_task_run_job_id === 'string' ? (row.resume_task_run_job_id as string) : undefined,
    stepKind: row.step_kind as PhaseKind,
    phaseDetail: typeof row.phase_detail === 'string' ? (row.phase_detail as string) : '',
    status: row.status as MarketAgentRunRow['status'],
    inputJson,
    resultJson: (row.result_json as Record<string, unknown> | null) ?? undefined,
    errorMessage: (row.error_message as string | null) ?? undefined,
    deadlineAt: (row.deadline_at as string | null) ?? undefined,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
    nervesTraceId: inputJson.nervesTraceId as string | undefined,
  };
}

type ClientFactory = () => Promise<SupabaseClient> | SupabaseClient;

export class MarketAgentRunRepository {
  constructor(private readonly clientFactory: ClientFactory = async () => getWorkflowDbClientOrServer()) {}

  private async getClient(): Promise<SupabaseClient> {
    const c = this.clientFactory();
    return c instanceof Promise ? c : Promise.resolve(c);
  }

  async createPendingRun(input: {
    ownerUserId: string;
    marketAgentProfileId?: string | null;
    employeeId: string;
    executionTaskId: string;
    originTaskRunJobId?: string;
    stepKind: PhaseKind;
    phaseDetail: string;
    input: TentacleRunInput;
    deadlineAt?: string | null;
  }): Promise<MarketAgentRunRow> {
    const supabase = await this.getClient();
    const now = new Date().toISOString();
    const { data, error } = await supabase
      .from('market_agent_runs')
      .insert({
        owner_user_id: input.ownerUserId,
        market_agent_profile_id: input.marketAgentProfileId ?? null,
        employee_id: input.employeeId,
        execution_task_id: input.executionTaskId,
        origin_task_run_job_id: input.originTaskRunJobId ?? null,
        step_kind: input.stepKind,
        phase_detail: input.phaseDetail,
        status: 'pending',
        input_json: input.input as unknown as Record<string, unknown>,
        deadline_at: input.deadlineAt ?? null,
        updated_at: now,
      })
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(`Failed to create market agent run: ${error?.message ?? 'unknown'}`);
    }
    return mapRow(data as Record<string, unknown>);
  }

  async listPendingForOwner(ownerUserId: string, limit: number): Promise<MarketAgentRunRow[]> {
    const supabase = await this.getClient();
    const { data, error } = await supabase
      .from('market_agent_runs')
      .select('*')
      .eq('owner_user_id', ownerUserId)
      .eq('status', 'pending')
      .order('created_at', { ascending: true })
      .limit(limit);

    if (error) {
      throw new Error(`Failed to list market agent runs: ${error.message}`);
    }
    return ((data ?? []) as Record<string, unknown>[]).map(mapRow);
  }

  async listPendingForProfile(marketAgentProfileId: string, limit: number): Promise<MarketAgentRunRow[]> {
    const supabase = await this.getClient();
    const { data, error } = await supabase
      .from('market_agent_runs')
      .select('*')
      .eq('market_agent_profile_id', marketAgentProfileId)
      .eq('status', 'pending')
      .order('created_at', { ascending: true })
      .limit(limit);

    if (error) {
      throw new Error(`Failed to list market agent runs by profile: ${error.message}`);
    }
    return ((data ?? []) as Record<string, unknown>[]).map(mapRow);
  }

  async findByIdForOwner(runId: string, ownerUserId: string): Promise<MarketAgentRunRow | null> {
    const supabase = await this.getClient();
    const { data, error } = await supabase
      .from('market_agent_runs')
      .select('*')
      .eq('id', runId)
      .eq('owner_user_id', ownerUserId)
      .maybeSingle();

    if (error) {
      throw new Error(`Failed to load market agent run: ${error.message}`);
    }
    if (!data) {
      return null;
    }
    return mapRow(data as Record<string, unknown>);
  }

  async markCompleted(
    runId: string,
    ownerUserId: string,
    result: {
      text?: string;
      images?: string[];
      nervesTraceId?: string;
      nervesCompletedAt?: string;
      resumeTaskRunJobId?: string;
    },
  ): Promise<MarketAgentRunRow> {
    const supabase = await this.getClient();
    const now = new Date().toISOString();
    const { data, error } = await supabase
      .from('market_agent_runs')
      .update({
        status: 'completed',
        result_json: result as unknown as Record<string, unknown>,
        resume_task_run_job_id:
          typeof (result as Record<string, unknown>).resumeTaskRunJobId === 'string'
            ? ((result as Record<string, unknown>).resumeTaskRunJobId as string)
            : null,
        updated_at: now,
      })
      .eq('id', runId)
      .eq('owner_user_id', ownerUserId)
      .eq('status', 'pending')
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(`Failed to complete market agent run: ${error?.message ?? 'not found or not pending'}`);
    }
    return mapRow(data as Record<string, unknown>);
  }
}
