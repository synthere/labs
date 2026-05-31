import type {
  ExecutionPlanCompiledTask,
  ExecutionPlanningTrace,
} from '@/types/execution-plan';
import type {
  OrchestrationTaskExecutorKind,
  OrchestrationTaskType,
} from '@/types/orchestration-graph';
import type {
  AssignmentPolicyDocument,
  AssignmentRole,
  AssignmentRolePolicy,
} from '@/types/workflow-execution';

const EXECUTION_TASK_TYPES: OrchestrationTaskType[] = [
  'analysis',
  'planning',
  'execution',
  'governance',
];

export const EXECUTION_TASK_EXECUTOR_KINDS: OrchestrationTaskExecutorKind[] = [
  'charter_review',
  'content_pipeline_bind',
  'content_pipeline_stage',
  'content_pipeline_run',
  'orchestration_graph_design',
  'governance_review',
  'research_pipeline',
  'analysis_pipeline',
  'staffing_pipeline',
  'tool_creation_pipeline',
];

const ASSIGNMENT_ROLES: AssignmentRole[] = [
  'owner',
  'executor',
  'reviewer',
  'guardian',
];

function asObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }
  return value as Record<string, unknown>;
}

function normalizeString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function normalizeStringList(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const items = value
    .map((entry) => normalizeString(entry))
    .filter((entry) => entry.length > 0);
  return [...new Set(items)];
}

function isOrchestrationTaskType(value: string): value is OrchestrationTaskType {
  return (EXECUTION_TASK_TYPES as string[]).includes(value);
}

function isOrchestrationTaskExecutorKind(value: string): value is OrchestrationTaskExecutorKind {
  return (EXECUTION_TASK_EXECUTOR_KINDS as string[]).includes(value);
}

function parseAssignmentRolePolicy(raw: unknown): AssignmentRolePolicy | undefined {
  const row = asObject(raw);
  const requiredCapabilities = normalizeStringList(row.requiredCapabilities);
  const optionalCapabilities = normalizeStringList(row.optionalCapabilities);
  const preferredEmployeeIds = normalizeStringList(row.preferredEmployeeIds);
  const preferredCapabilities = normalizeStringList(row.preferredCapabilities);
  const preferredCapability = normalizeString(row.preferredCapability);
  const roleLabel = normalizeString(row.roleLabel);
  const qualityTier = normalizeString(row.qualityTier);
  const deadline = normalizeString(row.deadline);
  const budgetCap =
    typeof row.budgetCap === 'number' && Number.isFinite(row.budgetCap)
      ? row.budgetCap
      : undefined;

  const policy: AssignmentRolePolicy = {};
  if (requiredCapabilities.length > 0) {
    policy.requiredCapabilities = requiredCapabilities;
  }
  if (optionalCapabilities.length > 0) {
    policy.optionalCapabilities = optionalCapabilities;
  }
  if (preferredEmployeeIds.length > 0) {
    policy.preferredEmployeeIds = preferredEmployeeIds;
  }
  if (preferredCapabilities.length > 0) {
    policy.preferredCapabilities = preferredCapabilities;
  }
  if (preferredCapability) {
    policy.preferredCapability = preferredCapability;
  }
  if (
    qualityTier === 'standard' ||
    qualityTier === 'high' ||
    qualityTier === 'critical'
  ) {
    policy.qualityTier = qualityTier;
  }
  if (typeof budgetCap === 'number') {
    policy.budgetCap = budgetCap;
  }
  if (deadline) {
    policy.deadline = deadline;
  }
  if (roleLabel) {
    policy.roleLabel = roleLabel;
  }
  if (Object.keys(policy).length === 0) {
    return undefined;
  }
  return policy;
}

export function parseAssignmentPolicyDocument(raw: unknown): AssignmentPolicyDocument {
  const row = asObject(raw);
  const rolesRaw = asObject(row.roles);
  const roles: Partial<Record<AssignmentRole, AssignmentRolePolicy>> = {};

  for (const role of ASSIGNMENT_ROLES) {
    const rolePolicy = parseAssignmentRolePolicy(rolesRaw[role]);
    if (rolePolicy) {
      roles[role] = rolePolicy;
    }
  }

  const preferredCapability = normalizeString(row.preferredCapability);
  const preferredCapabilities = normalizeStringList(row.preferredCapabilities);
  const preferredEmployeeIds = normalizeStringList(row.preferredEmployeeIds);
  const primaryRole = normalizeString(row.primaryRole);
  const fallbackRoleOrder = normalizeStringList(row.fallbackRoleOrder).filter(
    (role): role is AssignmentRole =>
      (ASSIGNMENT_ROLES as string[]).includes(role),
  );

  if (
    !roles.executor &&
    (preferredCapability || preferredCapabilities.length > 0 || preferredEmployeeIds.length > 0)
  ) {
    roles.executor = {
      ...(preferredEmployeeIds.length > 0 ? { preferredEmployeeIds } : {}),
      ...(preferredCapabilities.length > 0 ? { preferredCapabilities } : {}),
      ...(preferredCapability ? { preferredCapability } : {}),
    };
  }

  const policy: AssignmentPolicyDocument = {};
  if ((ASSIGNMENT_ROLES as string[]).includes(primaryRole)) {
    policy.primaryRole = primaryRole as AssignmentRole;
  }
  if (fallbackRoleOrder.length > 0) {
    policy.fallbackRoleOrder = fallbackRoleOrder;
  }
  if (Object.keys(roles).length > 0) {
    policy.roles = roles;
  }
  if (preferredCapability) {
    policy.preferredCapability = preferredCapability;
  }
  if (preferredCapabilities.length > 0) {
    policy.preferredCapabilities = preferredCapabilities;
  }
  if (preferredEmployeeIds.length > 0) {
    policy.preferredEmployeeIds = preferredEmployeeIds;
  }
  return policy;
}

export const TOOL_CREATION_PIPELINE_STAGES = [
  'design',
  'build',
  'verify',
  'release',
] as const;

export type ToolCreationPipelineStage = (typeof TOOL_CREATION_PIPELINE_STAGES)[number];

const TOOL_CREATION_PIPELINE_STAGE_SET = new Set<string>(
  TOOL_CREATION_PIPELINE_STAGES,
);

const TOOL_CREATION_DEFAULT_EXPANSION_STAGES: ToolCreationPipelineStage[] = [
  'design',
  'build',
  'verify',
  'release',
];

function isValidToolCreationStage(value: unknown): value is ToolCreationPipelineStage {
  return (
    typeof value === 'string' &&
    TOOL_CREATION_PIPELINE_STAGE_SET.has(value.trim().toLowerCase())
  );
}

function expandToolCreationPipelineTask(
  task: ExecutionPlanCompiledTask,
): ExecutionPlanCompiledTask[] {
  const baseKey = task.taskKey;
  const baseInput = task.inputJson ?? {};
  const originalDependencies = task.dependencies ?? [];

  return TOOL_CREATION_DEFAULT_EXPANSION_STAGES.map((stage, stageIndex) => ({
    taskKey: `${baseKey}_${stage}`,
    taskType: task.taskType,
    executorKind: 'tool_creation_pipeline',
    title: `${task.title} (${stage})`,
    goal: task.goal,
    priority: task.priority,
    inputJson: {
      ...baseInput,
      pipelineStage: stage,
    },
    terminationConditionJson: {
      output: `tool creation stage ${stage} delivered`,
    },
    ownerPolicyJson: task.ownerPolicyJson,
    dependencies:
      stageIndex === 0
        ? originalDependencies
        : [`${baseKey}_${TOOL_CREATION_DEFAULT_EXPANSION_STAGES[stageIndex - 1]}`],
  }));
}

function normalizeToolCreationPipelineTasks(
  tasks: ExecutionPlanCompiledTask[],
): ExecutionPlanCompiledTask[] {
  return tasks.flatMap((task) => {
    if (task.executorKind !== 'tool_creation_pipeline') {
      return [task];
    }
    const stage = (task.inputJson ?? {}).pipelineStage;
    if (isValidToolCreationStage(stage)) {
      return [
        {
          ...task,
          inputJson: {
            ...(task.inputJson ?? {}),
            pipelineStage: stage.trim().toLowerCase(),
          },
        },
      ];
    }
    return expandToolCreationPipelineTask(task);
  });
}

export function parseCompiledTasks(raw: unknown): ExecutionPlanCompiledTask[] {
  if (!Array.isArray(raw)) {
    return [];
  }

  const parsed = raw
    .map((item, index) => {
      const row = asObject(item);
      const taskKey = normalizeString(row.taskKey) || `planned_${index + 1}`;
      const taskType = normalizeString(row.taskType);
      const executorKind = normalizeString(row.executorKind);
      const title = normalizeString(row.title) || taskKey;
      const goal = normalizeString(row.goal) || title;
      const priority = normalizeString(row.priority) || 'medium';
      const dependencies = normalizeStringList(row.dependencies);

      return {
        taskKey,
        taskType: isOrchestrationTaskType(taskType) ? taskType : 'execution',
        executorKind: isOrchestrationTaskExecutorKind(executorKind)
          ? executorKind
          : 'orchestration_graph_design',
        title,
        goal,
        priority,
        inputJson: asObject(row.inputJson),
        terminationConditionJson:
          Object.keys(asObject(row.terminationConditionJson)).length > 0
            ? asObject(row.terminationConditionJson)
            : { output: 'task completed' },
        ownerPolicyJson: parseAssignmentPolicyDocument(row.ownerPolicyJson),
        dependencies,
      } satisfies ExecutionPlanCompiledTask;
    })
    .filter((task) => task.title.length > 0 && task.goal.length > 0);

  return normalizeToolCreationPipelineTasks(parsed);
}

export function getCompiledTasksFromPlanningTrace(
  trace: ExecutionPlanningTrace | undefined,
): ExecutionPlanCompiledTask[] {
  return parseCompiledTasks(trace?.finalDecision?.compiledTasks);
}
