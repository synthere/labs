// ============================================================
// DirectiveService — Directive Distribution & Dispute Escalation
// Requirements: 7.1, 7.2, 7.3, 7.4, 7.5
// ============================================================

import { getWorkflowDbClientOrServer } from '@/lib/supabase/workflow-db-context';

// ---- Types ----

export interface Directive {
  id: string;
  organizationId: string;
  content: string;
  createdAt: Date;
}

export interface DisputeEscalation {
  id: string;
  organizationId: string;
  description: string;
  involvedEmployees: string[];
  status: 'pending' | 'resolved';
  createdAt: Date;
}

export interface WeeklyReport {
  contentOutputCount: number;
  taskCompletionRate: number;
  revenueSummary: number;
  aiInterventionRequests: number;
}

// ---- Pure functions ----

/**
 * Determines whether a directive should be received by all employees.
 * Organization-level directives always go to all employees.
 */
export function shouldAllEmployeesReceive(directive: { content: string }): boolean {
  return directive.content.length >= 0;
}

/**
 * Computes task completion rate from completed and total counts.
 * Returns a value between 0 and 1.
 */
export function computeTaskCompletionRate(completed: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(completed / total, 1);
}

// ---- Directive CRUD ----

export async function publishDirective(
  orgId: string,
  content: string,
): Promise<Directive> {
  const supabase = await getWorkflowDbClientOrServer();
  if (!orgId || orgId.trim() === '') {
    throw new Error('Validation failed: organizationId is required');
  }
  if (!content || content.trim() === '') {
    throw new Error('Validation failed: content is required');
  }

  const { data, error } = await supabase
    .from('directives')
    .insert({ organization_id: orgId, content })
    .select()
    .single();

  if (error || !data) {
    throw new Error(`Failed to publish directive: ${error?.message ?? 'unknown error'}`);
  }

  const row = data as Record<string, unknown>;
  return mapDirectiveRow(row);
}

export async function getDirectives(orgId: string): Promise<Directive[]> {
  const supabase = await getWorkflowDbClientOrServer();
  const { data, error } = await supabase
    .from('directives')
    .select('*')
    .eq('organization_id', orgId)
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(`Failed to get directives: ${error.message}`);
  }

  return ((data ?? []) as Record<string, unknown>[]).map(mapDirectiveRow);
}

// ---- Dispute Escalation ----

export async function escalateDispute(
  orgId: string,
  disputeDescription: string,
  involvedEmployees: string[],
): Promise<DisputeEscalation> {
  const supabase = await getWorkflowDbClientOrServer();
  if (!orgId || orgId.trim() === '') {
    throw new Error('Validation failed: organizationId is required');
  }
  if (!disputeDescription || disputeDescription.trim() === '') {
    throw new Error('Validation failed: disputeDescription is required');
  }
  if (!involvedEmployees || involvedEmployees.length < 2) {
    throw new Error('Validation failed: at least 2 involved employees are required');
  }

  const { data, error } = await supabase
    .from('dispute_escalations')
    .insert({
      organization_id: orgId,
      description: disputeDescription,
      involved_employees: involvedEmployees,
      status: 'pending',
    })
    .select()
    .single();

  if (error || !data) {
    throw new Error(`Failed to escalate dispute: ${error?.message ?? 'unknown error'}`);
  }

  const row = data as Record<string, unknown>;
  return mapDisputeRow(row);
}

export async function getDisputeEscalations(orgId: string): Promise<DisputeEscalation[]> {
  const supabase = await getWorkflowDbClientOrServer();
  const { data, error } = await supabase
    .from('dispute_escalations')
    .select('*')
    .eq('organization_id', orgId)
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(`Failed to get dispute escalations: ${error.message}`);
  }

  return ((data ?? []) as Record<string, unknown>[]).map(mapDisputeRow);
}

// ---- Weekly Report ----

export async function getWeeklyReport(orgId: string): Promise<WeeklyReport> {
  const supabase = await getWorkflowDbClientOrServer();
  // Content output count: execution tasks completed in the last 7 days
  const oneWeekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

  const { data: workflows, error: wfError } = await supabase
    .from('orchestration_graphs')
    .select('id')
    .eq('organization_id', orgId);

  if (wfError) {
    throw new Error(`Failed to fetch orchestration graphs: ${wfError.message}`);
  }

  const graphIds = ((workflows ?? []) as Record<string, unknown>[])
    .map((row) => String(row.id ?? ''))
    .filter((id) => id !== '');
  const { data: taskRows, error: taskError } = graphIds.length
    ? await supabase
        .from('execution_tasks')
        .select('id, status')
        .in('orchestration_graph_id', graphIds)
        .gte('created_at', oneWeekAgo)
    : { data: [], error: null };
  if (taskError) {
    throw new Error(`Failed to fetch execution tasks: ${taskError.message}`);
  }
  const wfRows = (taskRows ?? []) as Record<string, unknown>[];
  const contentOutputCount = wfRows.filter((w) => w.status === 'completed').length;
  const totalWorkflows = wfRows.length;
  const taskCompletionRate = computeTaskCompletionRate(contentOutputCount, totalWorkflows);

  // Revenue summary: sum of revenue imported in the last 7 days
  const { data: revenues, error: revError } = await supabase
    .from('revenue_records')
    .select('amount')
    .eq('organization_id', orgId)
    .gte('import_timestamp', oneWeekAgo);

  if (revError) {
    throw new Error(`Failed to fetch revenue: ${revError.message}`);
  }

  const revenueSummary = ((revenues ?? []) as Record<string, unknown>[]).reduce(
    (sum, r) => sum + Number(r.amount),
    0,
  );

  // AI intervention requests: dispute escalations in the last 7 days
  const { data: disputes, error: dispError } = await supabase
    .from('dispute_escalations')
    .select('id')
    .eq('organization_id', orgId)
    .gte('created_at', oneWeekAgo);

  if (dispError) {
    throw new Error(`Failed to fetch disputes: ${dispError.message}`);
  }

  const aiInterventionRequests = (disputes ?? []).length;

  return {
    contentOutputCount,
    taskCompletionRate,
    revenueSummary,
    aiInterventionRequests,
  };
}

// ---- Row mappers ----

function mapDirectiveRow(row: Record<string, unknown>): Directive {
  return {
    id: row.id as string,
    organizationId: row.organization_id as string,
    content: row.content as string,
    createdAt: new Date(row.created_at as string),
  };
}

function mapDisputeRow(row: Record<string, unknown>): DisputeEscalation {
  return {
    id: row.id as string,
    organizationId: row.organization_id as string,
    description: row.description as string,
    involvedEmployees: row.involved_employees as string[],
    status: row.status as 'pending' | 'resolved',
    createdAt: new Date(row.created_at as string),
  };
}
