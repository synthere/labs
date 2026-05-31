import { getWorkflowDbClientOrServer } from '@/lib/supabase/workflow-db-context';
import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  CharterPolicyDocument,
  CharterVersion,
  OrganizationCharter,
  OrganizationCharterSnapshot,
  StrategicPlan,
  StrategicPlanAssumption,
  StrategicPlanGoal,
  StrategicPlanInitiative,
  StrategicPlanRisk,
} from '@/types/organization-charter';

type SupabaseClientFactory = () => Promise<SupabaseClient> | SupabaseClient;

function asObject(value: unknown): CharterPolicyDocument {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }
  return value as CharterPolicyDocument;
}

function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

function mapOrganizationCharterRow(row: Record<string, unknown>): OrganizationCharter {
  return {
    id: row.id as string,
    organizationId: row.organization_id as string,
    currentVersionId: (row.current_version as string | null) ?? undefined,
    status: row.status as OrganizationCharter['status'],
    createdBy: row.created_by as string,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}

function mapCharterVersionRow(row: Record<string, unknown>): CharterVersion {
  return {
    id: row.id as string,
    charterId: row.charter_id as string,
    versionNumber: Number(row.version_number ?? 0),
    vision: (row.vision as string | null) ?? '',
    mission: (row.mission as string | null) ?? '',
    domain: (row.domain as string | null) ?? '',
    constraintsJson: asObject(row.constraints_json),
    budgetPolicyJson: asObject(row.budget_policy_json),
    successMetricsJson: asObject(row.success_metrics_json),
    governancePolicyJson: asObject(row.governance_policy_json),
    createdBy: row.created_by as string,
    effectiveFrom: row.effective_from as string,
    createdAt: row.created_at as string,
  };
}

function mapStrategicPlanRow(row: Record<string, unknown>): StrategicPlan {
  return {
    id: row.id as string,
    organizationId: row.organization_id as string,
    charterVersionId: row.charter_version_id as string,
    planningHorizon: (row.planning_horizon as string | null) ?? '30d',
    status: row.status as StrategicPlan['status'],
    summary: (row.summary as string | null) ?? '',
    goals: asArray<StrategicPlanGoal>(row.goals_json),
    initiatives: asArray<StrategicPlanInitiative>(row.initiatives_json),
    risks: asArray<StrategicPlanRisk>(row.risks_json),
    assumptions: asArray<StrategicPlanAssumption>(row.assumptions_json),
    generatedByEmployeeId: (row.generated_by_employee_id as string | null) ?? undefined,
    planningProvider: (row.planning_provider as string | null) ?? undefined,
    planningModel: (row.planning_model as string | null) ?? undefined,
    approvalRequestedAt: (row.approval_requested_at as string | null) ?? undefined,
    approvedByUserId: (row.approved_by_user_id as string | null) ?? undefined,
    approvedAt: (row.approved_at as string | null) ?? undefined,
    rejectedByUserId: (row.rejected_by_user_id as string | null) ?? undefined,
    rejectedAt: (row.rejected_at as string | null) ?? undefined,
    rejectionReason: (row.rejection_reason as string | null) ?? undefined,
    generatedAt: row.generated_at as string,
    updatedAt: row.updated_at as string,
  };
}

export class OrganizationCharterRepository {
  constructor(
    private readonly clientFactory: SupabaseClientFactory = async () => getWorkflowDbClientOrServer(),
  ) {}

  private async getClient(): Promise<SupabaseClient> {
    return await this.clientFactory();
  }

  async getCurrentCharter(organizationId: string): Promise<OrganizationCharterSnapshot | null> {
    const supabase = await this.getClient();
    const { data: charterRow, error: charterError } = await supabase
      .from('organization_charters')
      .select('*')
      .eq('organization_id', organizationId)
      .maybeSingle();

    if (charterError) {
      throw new Error(`Failed to fetch organization charter: ${charterError.message}`);
    }

    if (!charterRow) {
      return null;
    }

    const charter = mapOrganizationCharterRow(charterRow as Record<string, unknown>);
    let currentVersion: CharterVersion | null = null;

    if (charter.currentVersionId) {
      const { data: versionRow, error: versionError } = await supabase
        .from('charter_versions')
        .select('*')
        .eq('id', charter.currentVersionId)
        .maybeSingle();

      if (versionError) {
        throw new Error(`Failed to fetch charter version: ${versionError.message}`);
      }

      currentVersion = versionRow
        ? mapCharterVersionRow(versionRow as Record<string, unknown>)
        : null;
    }

    return { charter, currentVersion };
  }

  async upsertCurrentCharter(input: {
    organizationId: string;
    actorUserId: string;
    vision: string;
    mission: string;
    domain: string;
    constraintsJson?: CharterPolicyDocument;
    budgetPolicyJson?: CharterPolicyDocument;
    successMetricsJson?: CharterPolicyDocument;
    governancePolicyJson?: CharterPolicyDocument;
  }): Promise<OrganizationCharterSnapshot> {
    const supabase = await this.getClient();
    const now = new Date().toISOString();
    const existing = await this.getCurrentCharter(input.organizationId);

    let charterId = existing?.charter.id;
    let nextVersionNumber = (existing?.currentVersion?.versionNumber ?? 0) + 1;

    if (!charterId) {
      const { data: charterRow, error: charterError } = await supabase
        .from('organization_charters')
        .insert({
          organization_id: input.organizationId,
          status: 'draft',
          created_by: input.actorUserId,
          created_at: now,
          updated_at: now,
        })
        .select('*')
        .single();

      if (charterError || !charterRow) {
        throw new Error(`Failed to create organization charter: ${charterError?.message ?? 'insert failed'}`);
      }

      charterId = (charterRow as Record<string, unknown>).id as string;
      nextVersionNumber = 1;
    }

    const { data: versionRow, error: versionError } = await supabase
      .from('charter_versions')
      .insert({
        charter_id: charterId,
        version_number: nextVersionNumber,
        vision: input.vision,
        mission: input.mission,
        domain: input.domain,
        constraints_json: input.constraintsJson ?? {},
        budget_policy_json: input.budgetPolicyJson ?? {},
        success_metrics_json: input.successMetricsJson ?? {},
        governance_policy_json: input.governancePolicyJson ?? {},
        created_by: input.actorUserId,
        effective_from: now,
        created_at: now,
      })
      .select('*')
      .single();

    if (versionError || !versionRow) {
      throw new Error(`Failed to create charter version: ${versionError?.message ?? 'insert failed'}`);
    }

    const versionId = (versionRow as Record<string, unknown>).id as string;
    const { error: updateError } = await supabase
      .from('organization_charters')
      .update({
        current_version: versionId,
        status: 'active',
        updated_at: now,
      })
      .eq('id', charterId);

    if (updateError) {
      throw new Error(`Failed to activate charter version: ${updateError.message}`);
    }

    const snapshot = await this.getCurrentCharter(input.organizationId);
    if (!snapshot) {
      throw new Error('Organization charter was created but could not be reloaded');
    }
    return snapshot;
  }

  async getLatestStrategicPlan(organizationId: string): Promise<StrategicPlan | null> {
    const supabase = await this.getClient();
    const { data, error } = await supabase
      .from('strategic_plans')
      .select('*')
      .eq('organization_id', organizationId)
      .order('generated_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      throw new Error(`Failed to fetch strategic plan: ${error.message}`);
    }

    return data ? mapStrategicPlanRow(data as Record<string, unknown>) : null;
  }

  async createStrategicPlan(input: {
    organizationId: string;
    charterVersionId: string;
    planningHorizon: string;
    summary: string;
    goals: StrategicPlanGoal[];
    initiatives: StrategicPlanInitiative[];
    risks: StrategicPlanRisk[];
    assumptions: StrategicPlanAssumption[];
    generatedByEmployeeId?: string | null;
    planningProvider?: string | null;
    planningModel?: string | null;
  }): Promise<StrategicPlan> {
    const supabase = await this.getClient();
    const now = new Date().toISOString();

    const { data, error } = await supabase
      .from('strategic_plans')
      .insert({
        organization_id: input.organizationId,
        charter_version_id: input.charterVersionId,
        planning_horizon: input.planningHorizon,
        status: 'pending_approval',
        summary: input.summary,
        goals_json: input.goals,
        initiatives_json: input.initiatives,
        risks_json: input.risks,
        assumptions_json: input.assumptions,
        generated_by_employee_id: input.generatedByEmployeeId ?? null,
        planning_provider: input.planningProvider ?? null,
        planning_model: input.planningModel ?? null,
        approval_requested_at: now,
        generated_at: now,
        updated_at: now,
      })
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(`Failed to create strategic plan: ${error?.message ?? 'insert failed'}`);
    }

    return mapStrategicPlanRow(data as Record<string, unknown>);
  }

  async getStrategicPlanById(planId: string): Promise<StrategicPlan | null> {
    const supabase = await this.getClient();
    const { data, error } = await supabase
      .from('strategic_plans')
      .select('*')
      .eq('id', planId)
      .maybeSingle();

    if (error) {
      throw new Error(`Failed to fetch strategic plan: ${error.message}`);
    }

    return data ? mapStrategicPlanRow(data as Record<string, unknown>) : null;
  }

  async getLatestApprovedStrategicPlan(organizationId: string): Promise<StrategicPlan | null> {
    const supabase = await this.getClient();
    const { data, error } = await supabase
      .from('strategic_plans')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('status', 'approved')
      .order('approved_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      throw new Error(`Failed to fetch approved strategic plan: ${error.message}`);
    }

    return data ? mapStrategicPlanRow(data as Record<string, unknown>) : null;
  }

  async approveStrategicPlan(input: {
    organizationId: string;
    planId: string;
    approverUserId: string;
  }): Promise<StrategicPlan> {
    const supabase = await this.getClient();
    const now = new Date().toISOString();

    const existing = await this.getStrategicPlanById(input.planId);
    if (!existing || existing.organizationId !== input.organizationId) {
      throw new Error('Strategic plan not found');
    }
    if (existing.status !== 'pending_approval') {
      throw new Error('Only pending strategic plans can be approved');
    }

    const { error: supersedeError } = await supabase
      .from('strategic_plans')
      .update({ status: 'superseded', updated_at: now })
      .eq('organization_id', input.organizationId)
      .eq('status', 'approved');

    if (supersedeError) {
      throw new Error(`Failed to supersede approved strategic plans: ${supersedeError.message}`);
    }

    const { data, error } = await supabase
      .from('strategic_plans')
      .update({
        status: 'approved',
        approved_by_user_id: input.approverUserId,
        approved_at: now,
        rejected_by_user_id: null,
        rejected_at: null,
        rejection_reason: null,
        updated_at: now,
      })
      .eq('id', input.planId)
      .eq('organization_id', input.organizationId)
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(`Failed to approve strategic plan: ${error?.message ?? 'update failed'}`);
    }

    return mapStrategicPlanRow(data as Record<string, unknown>);
  }

  async rejectStrategicPlan(input: {
    organizationId: string;
    planId: string;
    approverUserId: string;
    reason?: string;
  }): Promise<StrategicPlan> {
    const supabase = await this.getClient();
    const now = new Date().toISOString();

    const existing = await this.getStrategicPlanById(input.planId);
    if (!existing || existing.organizationId !== input.organizationId) {
      throw new Error('Strategic plan not found');
    }
    if (existing.status !== 'pending_approval') {
      throw new Error('Only pending strategic plans can be rejected');
    }

    const { data, error } = await supabase
      .from('strategic_plans')
      .update({
        status: 'rejected',
        rejected_by_user_id: input.approverUserId,
        rejected_at: now,
        rejection_reason: input.reason?.trim() || null,
        approved_by_user_id: null,
        approved_at: null,
        updated_at: now,
      })
      .eq('id', input.planId)
      .eq('organization_id', input.organizationId)
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(`Failed to reject strategic plan: ${error?.message ?? 'update failed'}`);
    }

    return mapStrategicPlanRow(data as Record<string, unknown>);
  }
}
