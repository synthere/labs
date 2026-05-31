import type { StrategicPlan, StrategicPlanInitiative } from '@/types/organization-charter';
import type {
  ExecutionPlanCompiledTask,
  ExecutionPlanningTrace,
} from '@/types/execution-plan';
import type { OrchestrationTaskExecutorKind } from '@/types/orchestration-graph';
import type {
  AssignmentPolicyDocument,
  AssignmentRolePolicy,
} from '@/types/workflow-execution';

function slugifyTaskKey(value: string, fallback: string): string {
  const normalized = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return normalized || fallback;
}

function includesAny(value: string, keywords: string[]): boolean {
  return keywords.some((keyword) => value.includes(keyword));
}

function inferExecutorKind(initiative: StrategicPlanInitiative): OrchestrationTaskExecutorKind {
  const text = `${initiative.title} ${initiative.rationale}`.toLowerCase();
  if (
    includesAny(text, [
      'content',
      'article',
      'publish',
      'media',
      'post',
      'newsletter',
      '内容',
      '发布',
      '文章',
      '媒体',
    ])
  ) {
    return 'content_pipeline_run';
  }
  if (
    includesAny(text, [
      'tool',
      'sdk',
      'mcp',
      'plugin',
      'devtools',
      'wrapper',
      'scaffold',
      '工具',
      '插件',
      '脚手架',
    ])
  ) {
    return 'tool_creation_pipeline';
  }
  if (
    includesAny(text, [
      'research',
      'explore',
      'discovery',
      '调研',
      '探索',
      '研究',
    ])
  ) {
    return 'research_pipeline';
  }
  if (
    includesAny(text, [
      'analysis',
      'diagnostic',
      'forecast',
      '分析',
      '诊断',
      '预测',
    ])
  ) {
    return 'analysis_pipeline';
  }
  if (
    includesAny(text, [
      'recruit',
      'hire',
      'staff',
      'capacity',
      '招聘',
      '招募',
      '扩编',
    ])
  ) {
    return 'staffing_pipeline';
  }
  return 'orchestration_graph_design';
}

function buildRolePolicy(
  requiredCapabilities: string[],
  optionalCapabilities: string[],
  roleLabel: string,
): AssignmentRolePolicy {
  return {
    requiredCapabilities,
    optionalCapabilities,
    roleLabel,
  };
}

function buildAssignmentPolicy(
  executorKind: OrchestrationTaskExecutorKind,
): AssignmentPolicyDocument {
  switch (executorKind) {
    case 'content_pipeline_run':
      return {
        primaryRole: 'executor',
        fallbackRoleOrder: ['owner', 'reviewer'],
        roles: {
          executor: buildRolePolicy(
            ['writing'],
            ['planning', 'visual', 'publishing'],
            'content_executor',
          ),
          owner: buildRolePolicy(
            ['coordination'],
            ['planning'],
            'content_owner',
          ),
          reviewer: buildRolePolicy(
            ['ethics'],
            ['strategy'],
            'content_reviewer',
          ),
        },
      };
    case 'research_pipeline':
      return {
        primaryRole: 'executor',
        fallbackRoleOrder: ['owner', 'reviewer'],
        roles: {
          executor: buildRolePolicy(
            ['research'],
            ['planning', 'exploration'],
            'research_executor',
          ),
          owner: buildRolePolicy(
            ['planning'],
            ['coordination'],
            'research_owner',
          ),
          reviewer: buildRolePolicy(
            ['ethics'],
            ['strategy'],
            'research_reviewer',
          ),
        },
      };
    case 'analysis_pipeline':
      return {
        primaryRole: 'executor',
        fallbackRoleOrder: ['reviewer', 'owner'],
        roles: {
          executor: buildRolePolicy(
            ['reasoning'],
            ['analysis', 'planning'],
            'analysis_executor',
          ),
          owner: buildRolePolicy(
            ['planning'],
            ['coordination'],
            'analysis_owner',
          ),
          reviewer: buildRolePolicy(
            ['ethics'],
            ['strategy'],
            'analysis_reviewer',
          ),
        },
      };
    case 'staffing_pipeline':
      return {
        primaryRole: 'executor',
        fallbackRoleOrder: ['owner', 'guardian'],
        roles: {
          executor: buildRolePolicy(
            ['planning'],
            ['coordination', 'mentoring'],
            'staffing_executor',
          ),
          owner: buildRolePolicy(
            ['coordination'],
            ['planning'],
            'staffing_owner',
          ),
          guardian: buildRolePolicy(
            ['ethics'],
            ['strategy'],
            'staffing_guardian',
          ),
        },
      };
    case 'tool_creation_pipeline':
      return {
        primaryRole: 'executor',
        fallbackRoleOrder: ['owner', 'reviewer'],
        roles: {
          executor: buildRolePolicy(
            ['reasoning'],
            ['planning', 'research'],
            'tool_builder',
          ),
          owner: buildRolePolicy(
            ['coordination'],
            ['planning'],
            'tool_owner',
          ),
          reviewer: buildRolePolicy(
            ['ethics'],
            ['strategy'],
            'tool_reviewer',
          ),
        },
      };
    case 'orchestration_graph_design':
    default:
      return {
        primaryRole: 'executor',
        fallbackRoleOrder: ['owner', 'reviewer'],
        roles: {
          executor: buildRolePolicy(
            ['planning'],
            ['strategy', 'coordination'],
            'graph_designer',
          ),
          owner: buildRolePolicy(
            ['coordination'],
            ['planning'],
            'graph_owner',
          ),
          reviewer: buildRolePolicy(
            ['ethics'],
            ['strategy'],
            'graph_reviewer',
          ),
        },
      };
  }
}

export function buildDeterministicCompiledTasksForStrategicPlan(input: {
  strategicPlan: StrategicPlan;
}): ExecutionPlanCompiledTask[] {
  const initiatives = input.strategicPlan.initiatives ?? [];
  if (initiatives.length === 0) {
    return [
      {
        taskKey: 'plan_execution_outline',
        taskType: 'planning',
        executorKind: 'orchestration_graph_design',
        title: 'Define initial execution outline',
        goal: 'Approved strategic plan has no structured initiatives; derive the first executable sequence.',
        priority: 'high',
        inputJson: {
          source: 'plan_fallback',
          strategicPlanId: input.strategicPlan.id,
        },
        terminationConditionJson: { output: 'execution outline created' },
        ownerPolicyJson: buildAssignmentPolicy('orchestration_graph_design'),
        dependencies: ['charter_alignment_review'],
      },
    ];
  }

  return initiatives.flatMap((initiative, index): ExecutionPlanCompiledTask[] => {
    const executorKind = inferExecutorKind(initiative);
    const baseSlug = slugifyTaskKey(initiative.title, `task_${index + 1}`);
    const initiativePrefix = `initiative_${index + 1}_${baseSlug}`;

    if (executorKind === 'tool_creation_pipeline') {
      const stages = ['design', 'build', 'verify', 'release'] as const;
      return stages.map((stage, stageIndex) => ({
        taskKey: `${initiativePrefix}_${stage}`,
        taskType: 'execution' as const,
        executorKind: 'tool_creation_pipeline' as const,
        title: `${initiative.title} (${stage})`,
        goal: initiative.rationale,
        priority: index < 2 ? 'high' : 'medium',
        inputJson: {
          source: 'strategic_plan_initiative',
          initiativeIndex: index,
          horizon: initiative.horizon ?? null,
          strategicPlanId: input.strategicPlan.id,
          pipelineStage: stage,
        },
        terminationConditionJson: { output: `tool creation stage ${stage} delivered` },
        ownerPolicyJson: buildAssignmentPolicy('tool_creation_pipeline'),
        dependencies:
          stageIndex === 0
            ? ['charter_alignment_review']
            : [`${initiativePrefix}_${stages[stageIndex - 1]}`],
      }));
    }

    return [
      {
        taskKey: initiativePrefix,
        taskType: executorKind === 'staffing_pipeline' ? 'planning' : 'execution',
        executorKind,
        title: initiative.title,
        goal: initiative.rationale,
        priority: index < 2 ? 'high' : 'medium',
        inputJson: {
          source: 'strategic_plan_initiative',
          initiativeIndex: index,
          horizon: initiative.horizon ?? null,
          strategicPlanId: input.strategicPlan.id,
        },
        terminationConditionJson: { output: 'initiative milestone delivered' },
        ownerPolicyJson: buildAssignmentPolicy(executorKind),
        dependencies: ['charter_alignment_review'],
      },
    ];
  });
}

export function buildExecutionPlanningTraceFromCompiledTasks(input: {
  strategicPlan: StrategicPlan;
  compiledTasks: ExecutionPlanCompiledTask[];
  compilerMode: string;
  warnings?: string[];
  modelMetadata?: Record<string, unknown>;
}): ExecutionPlanningTrace {
  const initiatives = input.strategicPlan.initiatives ?? [];
  const warnings = [...(input.warnings ?? [])];
  if (initiatives.length === 0) {
    warnings.push('no_initiatives_detected');
  }

  return {
    inputSnapshot: {
      strategicPlanId: input.strategicPlan.id,
      summary: input.strategicPlan.summary,
      initiativeCount: initiatives.length,
    },
    deliberation: {
      selectedExecutionModel:
        input.compilerMode === 'llm_execution_planner'
          ? 'llm_execution_plan'
          : 'deterministic_execution_plan',
      initiatives: initiatives.map((initiative, index) => ({
        index,
        title: initiative.title,
        rationale: initiative.rationale,
        horizon: initiative.horizon ?? null,
      })),
      compilerMode: input.compilerMode,
      ...(input.modelMetadata ? { modelMetadata: input.modelMetadata } : {}),
    },
    critic: {
      passed: warnings.length === 0,
      warnings,
      rules: [
        'task_title_non_empty',
        'goal_non_empty',
        'executor_kind_supported',
      ],
    },
    finalDecision: {
      compilerMode: input.compilerMode,
      accepted: true,
      compiledTasks: input.compiledTasks,
    },
  };
}
