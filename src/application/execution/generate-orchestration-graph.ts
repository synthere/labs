import { expandContentWorkflowPipelineTasks } from '@/application/execution/expand-content-workflow-pipeline-tasks';
import { generateExecutionPlanUseCase } from '@/application/planning/generate-execution-plan';
import { getCompiledTasksFromPlanningTrace } from '@/domain/execution/execution-plan-schema';
import { OrchestrationGraphRepository } from '@/infrastructure/db/supabase/repositories/orchestration-graph-repository';
import { OrganizationCharterRepository } from '@/infrastructure/db/supabase/repositories/organization-charter-repository';
import type { OrchestrationGraphSnapshot } from '@/types/orchestration-graph';
import type { ExecutionPlanningTrace } from '@/types/execution-plan';

function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }
  return { ...(value as Record<string, unknown>) };
}

export async function generateOrchestrationGraphUseCase(input: {
  organizationId: string;
  generatedByEmployeeId?: string | null;
  sourceExecutionPlanRevisionId?: string | null;
  planningTrace?: ExecutionPlanningTrace;
  charterRepository?: OrganizationCharterRepository;
  graphRepository?: OrchestrationGraphRepository;
}): Promise<OrchestrationGraphSnapshot> {
  const organizationId = input.organizationId.trim();
  if (!organizationId) {
    throw new Error('Validation failed: organizationId is required');
  }

  const charterRepository =
    input.charterRepository ?? new OrganizationCharterRepository();
  const graphRepository = input.graphRepository ?? new OrchestrationGraphRepository();

  const strategicPlan = await charterRepository.getLatestApprovedStrategicPlan(
    organizationId,
  );
  if (!strategicPlan) {
    throw new Error(
      'Cannot generate orchestration graph without an approved strategic plan',
    );
  }

  const effectivePlanningTrace =
    input.planningTrace ??
    (await generateExecutionPlanUseCase({
      organizationId,
      strategicPlan,
    }));

  // Filter out system-reserved task keys that are always injected by this function.
  const RESERVED_TASK_KEYS = new Set(['charter_alignment_review', 'governance_watch']);

  const rawCompiledTasks = getCompiledTasksFromPlanningTrace(effectivePlanningTrace).filter(
    (task) => !RESERVED_TASK_KEYS.has(task.taskKey),
  );

  // Build the full set of known task keys (all compiled taskKeys + reserved system tasks).
  // Dependencies that point to unknown keys are silently dropped by the repository,
  // which would cause downstream tasks to dispatch before their prerequisites. Rewrite
  // unknown deps to 'charter_alignment_review' so the task is at least gated on the
  // system-level alignment check rather than firing prematurely.
  const knownTaskKeys = new Set<string>([
    ...rawCompiledTasks.map((task) => task.taskKey),
    'charter_alignment_review',
    'governance_watch',
  ]);
  const droppedDependencyRewrites: Array<{ taskKey: string; droppedDependency: string }> = [];

  const initiativeTasks = rawCompiledTasks.map((task) => {
    const rawDeps =
      Array.isArray(task.dependencies) && task.dependencies.length > 0
        ? task.dependencies
        : ['charter_alignment_review'];
    const validDeps: string[] = [];
    for (const dep of rawDeps) {
      if (knownTaskKeys.has(dep)) {
        validDeps.push(dep);
      } else {
        droppedDependencyRewrites.push({ taskKey: task.taskKey, droppedDependency: dep });
      }
    }
    const dependencies = validDeps.length > 0 ? validDeps : ['charter_alignment_review'];

    return {
      taskKey: task.taskKey,
      taskType: task.taskType,
      executorKind: task.executorKind,
      title: task.title,
      goal: task.goal,
      priority: task.priority || 'medium',
      inputJson: task.inputJson ?? {},
      terminationConditionJson:
        task.terminationConditionJson ?? { output: 'task completed' },
      ownerPolicyJson: asRecord(task.ownerPolicyJson),
      dependencies,
      assignments: [],
    };
  });

  if (droppedDependencyRewrites.length > 0) {
    console.warn('[orchestration-graph-generate] rewrote unknown dependencies to charter_alignment_review', {
      organizationId,
      rewrites: droppedDependencyRewrites,
    });
  }

  const executionTasks =
    initiativeTasks.length > 0
      ? expandContentWorkflowPipelineTasks(initiativeTasks)
      : [
          {
            taskKey: 'plan_execution_outline',
            taskType: 'planning' as const,
            executorKind: 'orchestration_graph_design' as const,
            title: 'Define initial execution outline',
            goal: 'Approved strategic plan has no structured initiatives; derive the first executable sequence.',
            priority: 'high',
            inputJson: { source: 'plan_fallback' },
            terminationConditionJson: { output: 'execution outline created' },
            ownerPolicyJson: asRecord({
              primaryRole: 'executor',
              fallbackRoleOrder: ['owner'],
              roles: {
                executor: {
                  requiredCapabilities: ['planning'],
                  optionalCapabilities: ['strategy'],
                },
                owner: {
                  requiredCapabilities: ['coordination'],
                  optionalCapabilities: ['planning'],
                },
              },
            }),
            dependencies: ['charter_alignment_review'],
            assignments: [],
          },
        ];

  return graphRepository.createGraph({
    organizationId,
    strategicPlanId: strategicPlan.id,
    sourceExecutionPlanRevisionId: input.sourceExecutionPlanRevisionId ?? null,
    summary: `Orchestration graph compiled from plan revision for strategic plan: ${strategicPlan.summary}`,
    generatedByEmployeeId: input.generatedByEmployeeId ?? null,
    tasks: [
      {
        taskKey: 'charter_alignment_review',
        taskType: 'analysis',
        executorKind: 'charter_review',
        title: 'Check charter-to-plan alignment',
        goal: 'Confirm the active strategic plan still reflects the charter before execution starts.',
        priority: 'high',
        inputJson: {
          strategicPlanId: strategicPlan.id,
          charterVersionId: strategicPlan.charterVersionId,
          planningTrace: effectivePlanningTrace,
        },
        terminationConditionJson: {
          output: 'alignment confirmed or changes requested',
        },
        ownerPolicyJson: asRecord({
          primaryRole: 'executor',
          fallbackRoleOrder: ['owner'],
          roles: {
            executor: {
              requiredCapabilities: ['planning'],
              optionalCapabilities: ['strategy'],
            },
            owner: {
              requiredCapabilities: ['coordination'],
              optionalCapabilities: ['planning'],
            },
          },
        }),
        assignments: [],
      },
      ...executionTasks,
      {
        taskKey: 'governance_watch',
        taskType: 'governance',
        executorKind: 'governance_review',
        title: 'Monitor execution risk and escalation triggers',
        goal: 'Observe the execution loop and surface governance events when thresholds are crossed.',
        priority: 'medium',
        inputJson: {
          strategicPlanId: strategicPlan.id,
          watch: ['budget', 'policy', 'quality', 'runtime_health'],
        },
        terminationConditionJson: { output: 'risk log updated' },
        ownerPolicyJson: asRecord({
          primaryRole: 'executor',
          fallbackRoleOrder: ['guardian', 'owner'],
          roles: {
            executor: {
              requiredCapabilities: ['ethics'],
              optionalCapabilities: ['strategy'],
            },
            guardian: {
              requiredCapabilities: ['ethics'],
              optionalCapabilities: ['strategy'],
            },
            owner: {
              requiredCapabilities: ['coordination'],
              optionalCapabilities: ['planning'],
            },
          },
        }),
        dependencies: ['charter_alignment_review'],
        assignments: [],
      },
    ],
  });
}
