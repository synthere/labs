import { getWorkflowDbClientOrServer } from '@/lib/supabase/workflow-db-context';
import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  OrchestrationGraph,
  OrchestrationGraphSnapshot,
  OrchestrationTask,
  OrchestrationTaskNode,
  TaskAssignment,
} from '@/types/orchestration-graph';

type SupabaseClientFactory = () => Promise<SupabaseClient> | SupabaseClient;

function asObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }
  return value as Record<string, unknown>;
}

function mapOrchestrationGraphRow(row: Record<string, unknown>): OrchestrationGraph {
  return {
    id: row.id as string,
    organizationId: row.organization_id as string,
    strategicPlanId: row.strategic_plan_id as string,
    sourceExecutionPlanRevisionId: (row.source_execution_plan_revision_id as string | null) ?? undefined,
    status: row.status as OrchestrationGraph['status'],
    graphVersion: Number(row.graph_version ?? 1),
    summary: (row.summary as string | null) ?? '',
    generatedByEmployeeId: (row.generated_by_employee_id as string | null) ?? undefined,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}

function mapOrchestrationTaskRow(row: Record<string, unknown>): OrchestrationTask {
  return {
    id: row.id as string,
    orchestrationGraphId: row.orchestration_graph_id as string,
    taskKey: row.task_key as string,
    taskType: row.task_type as OrchestrationTask['taskType'],
    executorKind: row.executor_kind as OrchestrationTask['executorKind'],
    workflowRunJobId: (row.workflow_run_job_id as string | null) ?? undefined,
    title: (row.title as string | null) ?? '',
    goal: (row.goal as string | null) ?? '',
    priority: (row.priority as string | null) ?? 'medium',
    status: row.status as OrchestrationTask['status'],
    inputJson: asObject(row.input_json),
    outputJson: asObject(row.output_json),
    terminationConditionJson: asObject(row.termination_condition_json),
    ownerPolicyJson: asObject(row.owner_policy_json),
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}

function mapTaskAssignmentRow(row: Record<string, unknown>): TaskAssignment {
  return {
    id: row.id as string,
    taskId: row.task_id as string,
    assigneeType: row.assignee_type as TaskAssignment['assigneeType'],
    assigneeId: (row.assignee_id as string | null) ?? undefined,
    selectionReason: (row.selection_reason as string | null) ?? '',
    capabilityScore: Number(row.capability_score ?? 0),
    costScore: Number(row.cost_score ?? 0),
    reliabilityScore: Number(row.reliability_score ?? 0),
    fallbackPolicyJson: asObject(row.fallback_policy_json),
    createdAt: row.created_at as string,
  };
}

async function loadOrchestrationGraphSnapshot(
  supabase: SupabaseClient,
  graphRow: Record<string, unknown> | null,
): Promise<OrchestrationGraphSnapshot | null> {
  if (!graphRow) {
    return null;
  }

  const graph = mapOrchestrationGraphRow(graphRow);

  const { data: taskRows, error: taskError } = await supabase
    .from('execution_tasks')
    .select('*')
    .eq('orchestration_graph_id', graph.id)
    .order('created_at', { ascending: true });

  if (taskError) {
    throw new Error(`Failed to fetch orchestration tasks: ${taskError.message}`);
  }

  const taskIds = ((taskRows ?? []) as Array<Record<string, unknown>>).map((row) => row.id as string);

  const { data: dependencyRows, error: dependencyError } = await supabase
    .from('task_dependencies')
    .select('task_id, depends_on_task_id')
    .in('task_id', taskIds);

  if (dependencyError) {
    throw new Error(`Failed to fetch task dependencies: ${dependencyError.message}`);
  }

  const { data: assignmentRows, error: assignmentError } = await supabase
    .from('task_assignments')
    .select('*')
    .in('task_id', taskIds)
    .order('created_at', { ascending: true });

  if (assignmentError) {
    throw new Error(`Failed to fetch task assignments: ${assignmentError.message}`);
  }

  const dependenciesByTask = new Map<string, string[]>();
  for (const row of (dependencyRows ?? []) as Array<Record<string, unknown>>) {
    const taskId = row.task_id as string;
    const list = dependenciesByTask.get(taskId) ?? [];
    list.push(row.depends_on_task_id as string);
    dependenciesByTask.set(taskId, list);
  }

  const assignmentsByTask = new Map<string, TaskAssignment[]>();
  for (const row of (assignmentRows ?? []) as Array<Record<string, unknown>>) {
    const assignment = mapTaskAssignmentRow(row);
    const list = assignmentsByTask.get(assignment.taskId) ?? [];
    list.push(assignment);
    assignmentsByTask.set(assignment.taskId, list);
  }

  const tasks: OrchestrationTaskNode[] = ((taskRows ?? []) as Array<Record<string, unknown>>).map((row) => {
    const task = mapOrchestrationTaskRow(row);
    return {
      ...task,
      dependencies: dependenciesByTask.get(task.id) ?? [],
      assignments: assignmentsByTask.get(task.id) ?? [],
    };
  });

  return { graph, tasks };
}

export type OrchestrationGraphCreateInput = {
  organizationId: string;
  strategicPlanId: string;
  sourceExecutionPlanRevisionId?: string | null;
  summary: string;
  generatedByEmployeeId?: string | null;
  tasks: Array<{
    taskKey: string;
    taskType: OrchestrationTask['taskType'];
    executorKind: OrchestrationTask['executorKind'];
    title: string;
    goal: string;
    priority: string;
    inputJson?: Record<string, unknown>;
    terminationConditionJson?: Record<string, unknown>;
    ownerPolicyJson?: Record<string, unknown>;
    dependencies?: string[];
    assignments?: Array<{
      assigneeType: TaskAssignment['assigneeType'];
      assigneeId?: string | null;
      selectionReason: string;
      capabilityScore?: number;
      costScore?: number;
      reliabilityScore?: number;
      fallbackPolicyJson?: Record<string, unknown>;
    }>;
  }>;
};

export class OrchestrationGraphRepository {
  constructor(
    private readonly clientFactory: SupabaseClientFactory = async () => getWorkflowDbClientOrServer(),
  ) {}

  private async getClient(): Promise<SupabaseClient> {
    return await this.clientFactory();
  }

  async listGraphVersions(organizationId: string, limit = 20): Promise<OrchestrationGraph[]> {
    const supabase = await this.getClient();
    const safeLimit = Number.isFinite(limit) ? Math.max(1, Math.min(100, Math.floor(limit))) : 20;
    const { data, error } = await supabase
      .from('orchestration_graphs')
      .select('*')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false })
      .limit(safeLimit);

    if (error) {
      throw new Error(`Failed to list orchestration graph versions: ${error.message}`);
    }

    return ((data ?? []) as Array<Record<string, unknown>>).map(mapOrchestrationGraphRow);
  }

  async getLatestGraph(organizationId: string): Promise<OrchestrationGraphSnapshot | null> {
    const supabase = await this.getClient();
    const { data: graphRow, error: graphError } = await supabase
      .from('orchestration_graphs')
      .select('*')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (graphError) {
      throw new Error(`Failed to fetch orchestration graph: ${graphError.message}`);
    }

    return loadOrchestrationGraphSnapshot(supabase, (graphRow as Record<string, unknown> | null) ?? null);
  }

  async markLatestGraphNeedsRevalidation(input: {
    organizationId: string;
    reason: string;
    triggeredByUserId?: string;
  }): Promise<void> {
    const organizationId = input.organizationId.trim();
    if (!organizationId) {
      throw new Error('organizationId is required');
    }

    const supabase = await this.getClient();
    const { data: graphRow, error: graphError } = await supabase
      .from('orchestration_graphs')
      .select('id, status')
      .eq('organization_id', organizationId)
      .eq('status', 'active')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (graphError) {
      throw new Error(`Failed to load active orchestration graph for revalidation: ${graphError.message}`);
    }

    if (!graphRow) {
      return;
    }

    const graphId = (graphRow as Record<string, unknown>).id as string;
    const now = new Date().toISOString();
    const reason = input.reason.trim() || 'charter_updated';
    const revalidationEvent = {
      needsRevalidation: true,
      reason,
      triggeredByUserId: input.triggeredByUserId ?? null,
      requestedAt: now,
    };

    const { error: graphUpdateError } = await supabase
      .from('orchestration_graphs')
      .update({
        status: 'draft',
        updated_at: now,
      })
      .eq('id', graphId);

    if (graphUpdateError) {
      throw new Error(`Failed to mark orchestration graph as needs revalidation: ${graphUpdateError.message}`);
    }

    const { data: activeTaskRows, error: taskLoadError } = await supabase
      .from('execution_tasks')
      .select('id, output_json')
      .eq('orchestration_graph_id', graphId)
      .in('status', ['pending', 'queued', 'running']);

    if (taskLoadError) {
      throw new Error(`Failed to load orchestration tasks for revalidation: ${taskLoadError.message}`);
    }

    for (const row of (activeTaskRows ?? []) as Array<Record<string, unknown>>) {
      const taskId = row.id as string;
      const mergedOutput = {
        ...asObject(row.output_json),
        revalidation: revalidationEvent,
      };
      const { error: updateTaskError } = await supabase
        .from('execution_tasks')
        .update({
          status: 'blocked',
          output_json: mergedOutput,
          updated_at: now,
        })
        .eq('id', taskId);

      if (updateTaskError) {
        throw new Error(`Failed to block orchestration task for revalidation: ${updateTaskError.message}`);
      }
    }
  }

  async getGraphById(graphId: string): Promise<OrchestrationGraphSnapshot | null> {
    const supabase = await this.getClient();
    const { data: graphRow, error } = await supabase
      .from('orchestration_graphs')
      .select('*')
      .eq('id', graphId)
      .maybeSingle();

    if (error) {
      throw new Error(`Failed to fetch orchestration graph by id: ${error.message}`);
    }

    return loadOrchestrationGraphSnapshot(supabase, (graphRow as Record<string, unknown> | null) ?? null);
  }

  async listActiveGraphIds(limit = 20): Promise<string[]> {
    const supabase = await this.getClient();
    const safeLimit = Number.isFinite(limit) ? Math.max(1, Math.min(100, Math.floor(limit))) : 20;
    const { data, error } = await supabase
      .from('orchestration_graphs')
      .select('id')
      .eq('status', 'active')
      .order('created_at', { ascending: true })
      .limit(safeLimit);

    if (error) {
      throw new Error(`Failed to list active orchestration graphs: ${error.message}`);
    }

    return ((data ?? []) as Array<Record<string, unknown>>).map((row) => row.id as string);
  }

  async createGraph(input: OrchestrationGraphCreateInput): Promise<OrchestrationGraphSnapshot> {
    const supabase = await this.getClient();
    const now = new Date().toISOString();
    const latest = await this.getLatestGraph(input.organizationId);
    const nextVersion = (latest?.graph.graphVersion ?? 0) + 1;

    if (latest?.graph.status === 'active') {
      const { error: archiveError } = await supabase
        .from('orchestration_graphs')
        .update({ status: 'archived', updated_at: now })
        .eq('id', latest.graph.id);

      if (archiveError) {
        throw new Error(`Failed to archive previous orchestration graph: ${archiveError.message}`);
      }
    }

    const { data: graphRow, error: graphError } = await supabase
      .from('orchestration_graphs')
      .insert({
        organization_id: input.organizationId,
        strategic_plan_id: input.strategicPlanId,
        source_execution_plan_revision_id: input.sourceExecutionPlanRevisionId ?? null,
        status: 'active',
        graph_version: nextVersion,
        summary: input.summary,
        generated_by_employee_id: input.generatedByEmployeeId ?? null,
        created_at: now,
        updated_at: now,
      })
      .select('*')
      .single();

    if (graphError || !graphRow) {
      throw new Error(`Failed to create orchestration graph: ${graphError?.message ?? 'insert failed'}`);
    }

    const graph = mapOrchestrationGraphRow(graphRow as Record<string, unknown>);
    const taskIdByKey = new Map<string, string>();

    for (const task of input.tasks) {
      const { data: taskRow, error: taskError } = await supabase
        .from('execution_tasks')
        .insert({
          orchestration_graph_id: graph.id,
          task_key: task.taskKey,
          task_type: task.taskType,
          executor_kind: task.executorKind,
          title: task.title,
          goal: task.goal,
          priority: task.priority,
          status: 'pending',
          input_json: task.inputJson ?? {},
          output_json: {},
          termination_condition_json: task.terminationConditionJson ?? {},
          owner_policy_json: task.ownerPolicyJson ?? {},
          created_at: now,
          updated_at: now,
        })
        .select('*')
        .single();

      if (taskError || !taskRow) {
        throw new Error(`Failed to create orchestration task: ${taskError?.message ?? 'insert failed'}`);
      }

      const taskId = (taskRow as Record<string, unknown>).id as string;
      taskIdByKey.set(task.taskKey, taskId);

      for (const assignment of task.assignments ?? []) {
        const { error: assignmentError } = await supabase
          .from('task_assignments')
          .insert({
            task_id: taskId,
            assignee_type: assignment.assigneeType,
            assignee_id: assignment.assigneeId ?? null,
            selection_reason: assignment.selectionReason,
            capability_score: assignment.capabilityScore ?? 0,
            cost_score: assignment.costScore ?? 0,
            reliability_score: assignment.reliabilityScore ?? 0,
            fallback_policy_json: assignment.fallbackPolicyJson ?? {},
            created_at: now,
          });

        if (assignmentError) {
          throw new Error(`Failed to create task assignment: ${assignmentError.message}`);
        }
      }
    }

    for (const task of input.tasks) {
      const taskId = taskIdByKey.get(task.taskKey);
      if (!taskId) continue;
      for (const dependencyKey of task.dependencies ?? []) {
        const dependsOnTaskId = taskIdByKey.get(dependencyKey);
        if (!dependsOnTaskId) continue;
        const { error: dependencyError } = await supabase
          .from('task_dependencies')
          .insert({
            task_id: taskId,
            depends_on_task_id: dependsOnTaskId,
            created_at: now,
          });

        if (dependencyError) {
          throw new Error(`Failed to create task dependency: ${dependencyError.message}`);
        }
      }
    }

    const snapshot = await this.getLatestGraph(input.organizationId);
    if (!snapshot) {
      throw new Error('Orchestration graph was created but could not be reloaded');
    }
    return snapshot;
  }

  async findTaskById(taskId: string): Promise<OrchestrationTaskNode | null> {
    const supabase = await this.getClient();
    const { data: taskRow, error: taskError } = await supabase
      .from('execution_tasks')
      .select('*')
      .eq('id', taskId)
      .maybeSingle();

    if (taskError) {
      throw new Error(`Failed to fetch orchestration task: ${taskError.message}`);
    }

    if (!taskRow) {
      return null;
    }

    const task = mapOrchestrationTaskRow(taskRow as Record<string, unknown>);

    const { data: dependencies, error: dependenciesError } = await supabase
      .from('task_dependencies')
      .select('depends_on_task_id')
      .eq('task_id', taskId);

    if (dependenciesError) {
      throw new Error(`Failed to fetch task dependencies: ${dependenciesError.message}`);
    }

    const { data: assignments, error: assignmentsError } = await supabase
      .from('task_assignments')
      .select('*')
      .eq('task_id', taskId)
      .order('created_at', { ascending: true });

    if (assignmentsError) {
      throw new Error(`Failed to fetch task assignments: ${assignmentsError.message}`);
    }

    return {
      ...task,
      dependencies: ((dependencies ?? []) as Array<Record<string, unknown>>).map((row) => row.depends_on_task_id as string),
      assignments: ((assignments ?? []) as Array<Record<string, unknown>>).map(mapTaskAssignmentRow),
    };
  }

  /**
   * Atomically claim a task for dispatch to prevent duplicate concurrent dispatches.
   *
   * Returns `true` when the caller successfully transitioned the task from a
   * dispatchable status ('pending' | 'failed') or a stale queued/running status
   * (older than `staleQueuedMs`) to 'queued'. Returns `false` when another
   * concurrent worker already claimed it or the task is otherwise not eligible.
   */
  async claimTaskForDispatch(input: {
    taskId: string;
    staleQueuedMs?: number;
  }): Promise<boolean> {
    const supabase = await this.getClient();
    const now = new Date();
    const nowIso = now.toISOString();
    const staleQueuedMs =
      typeof input.staleQueuedMs === 'number' && Number.isFinite(input.staleQueuedMs) && input.staleQueuedMs > 0
        ? input.staleQueuedMs
        : 15 * 60_000;
    const staleBeforeIso = new Date(now.getTime() - staleQueuedMs).toISOString();

    const { data, error } = await supabase
      .from('execution_tasks')
      .update({ status: 'queued', updated_at: nowIso })
      .eq('id', input.taskId)
      .or(
        `status.eq.pending,status.eq.failed,and(status.in.(queued,running),updated_at.lt.${staleBeforeIso})`,
      )
      .select('id');

    if (error) {
      throw new Error(`Failed to claim orchestration task: ${error.message}`);
    }
    return Array.isArray(data) && data.length > 0;
  }

  async markTaskQueued(taskId: string, outputJson: Record<string, unknown>): Promise<void> {
    const supabase = await this.getClient();
    const now = new Date().toISOString();
    const workflowRunJobId =
      typeof outputJson.workflowRunJobId === 'string' && outputJson.workflowRunJobId.trim() !== ''
        ? outputJson.workflowRunJobId.trim()
        : null;
    const { error } = await supabase
      .from('execution_tasks')
      .update({
        status: 'queued',
        output_json: outputJson,
        workflow_run_job_id: workflowRunJobId,
        updated_at: now,
      })
      .eq('id', taskId);

    if (error) {
      throw new Error(`Failed to mark task as queued: ${error.message}`);
    }
  }

  async mergeTaskOutputJson(input: { taskId: string; outputJson: Record<string, unknown> }): Promise<void> {
    const supabase = await this.getClient();
    const now = new Date().toISOString();
    const { data: currentRow, error: currentError } = await supabase
      .from('execution_tasks')
      .select('output_json')
      .eq('id', input.taskId)
      .maybeSingle();

    if (currentError) {
      throw new Error(`Failed to load orchestration task output: ${currentError.message}`);
    }

    const mergedOutput = {
      ...asObject((currentRow as Record<string, unknown> | null)?.output_json),
      ...input.outputJson,
    };

    const { error } = await supabase
      .from('execution_tasks')
      .update({
        output_json: mergedOutput,
        updated_at: now,
      })
      .eq('id', input.taskId);

    if (error) {
      throw new Error(`Failed to merge orchestration task output: ${error.message}`);
    }
  }

  async updateTaskStatus(input: {
    taskId: string;
    status: OrchestrationTask['status'];
    outputJson?: Record<string, unknown>;
  }): Promise<void> {
    const supabase = await this.getClient();
    const now = new Date().toISOString();
    const { data: currentRow, error: currentError } = await supabase
      .from('execution_tasks')
      .select('output_json')
      .eq('id', input.taskId)
      .maybeSingle();

    if (currentError) {
      throw new Error(`Failed to load orchestration task status: ${currentError.message}`);
    }

    const mergedOutput = {
      ...asObject((currentRow as Record<string, unknown> | null)?.output_json),
      ...(input.outputJson ?? {}),
    };

    const { error } = await supabase
      .from('execution_tasks')
      .update({
        status: input.status,
        output_json: mergedOutput,
        updated_at: now,
      })
      .eq('id', input.taskId);

    if (error) {
      throw new Error(`Failed to update orchestration task status: ${error.message}`);
    }
  }

  async recordTaskAssignment(input: {
    taskId: string;
    assigneeType: TaskAssignment['assigneeType'];
    assigneeId?: string | null;
    selectionReason: string;
    capabilityScore?: number;
    costScore?: number;
    reliabilityScore?: number;
    fallbackPolicyJson?: Record<string, unknown>;
  }): Promise<void> {
    const supabase = await this.getClient();
    const now = new Date().toISOString();
    const { error } = await supabase.from('task_assignments').insert({
      task_id: input.taskId,
      assignee_type: input.assigneeType,
      assignee_id: input.assigneeId ?? null,
      selection_reason: input.selectionReason,
      capability_score: input.capabilityScore ?? 0.8,
      cost_score: input.costScore ?? 0.5,
      reliability_score: input.reliabilityScore ?? 0.7,
      fallback_policy_json: input.fallbackPolicyJson ?? {},
      created_at: now,
    });

    if (error) {
      throw new Error(`Failed to record task assignment: ${error.message}`);
    }
  }

  async syncTaskFromWorkflowRunJob(input: {
    workflowRunJobId: string;
    /** Prefer direct task lookup when the job was queued from orchestration (appendix A). */
    executionTaskId?: string | null;
    status: Extract<OrchestrationTask['status'], 'completed' | 'failed'>;
    outputJson: Record<string, unknown>;
  }): Promise<void> {
    const workflowRunJobId = input.workflowRunJobId.trim();
    if (!workflowRunJobId) {
      throw new Error('workflowRunJobId is required');
    }

    const supabase = await this.getClient();
    const now = new Date().toISOString();

    const executionTaskId =
      typeof input.executionTaskId === 'string' ? input.executionTaskId.trim() : '';

    let currentRow: { id: string; output_json?: unknown } | null = null;

    if (executionTaskId.length > 0) {
      const { data: byTaskId, error: byTaskErr } = await supabase
        .from('execution_tasks')
        .select('id, output_json')
        .eq('id', executionTaskId)
        .maybeSingle();
      if (byTaskErr) {
        throw new Error(`Failed to load orchestration task by id: ${byTaskErr.message}`);
      }
      if (byTaskId) {
        currentRow = byTaskId as { id: string; output_json?: unknown };
      }
    }

    if (!currentRow) {
      const { data: byJob, error: currentError } = await supabase
        .from('execution_tasks')
        .select('id, output_json')
        .eq('workflow_run_job_id', workflowRunJobId)
        .maybeSingle();

      if (currentError) {
        throw new Error(`Failed to load orchestration task bridge: ${currentError.message}`);
      }
      currentRow = byJob as { id: string; output_json?: unknown } | null;
    }

    if (!currentRow) {
      return;
    }

    const mergedOutput = {
      ...asObject((currentRow as Record<string, unknown>).output_json),
      ...input.outputJson,
      workflowRunJobId,
    };

    const { error } = await supabase
      .from('execution_tasks')
      .update({
        status: input.status,
        output_json: mergedOutput,
        updated_at: now,
      })
      .eq('id', (currentRow as Record<string, unknown>).id as string);

    if (error) {
      throw new Error(`Failed to sync orchestration task from workflow job: ${error.message}`);
    }
  }
}

