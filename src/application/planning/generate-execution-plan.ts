import {
  buildDeterministicCompiledTasksForStrategicPlan,
  buildExecutionPlanningTraceFromCompiledTasks,
} from '@/domain/execution/compile-execution-plan';
import { parseCompiledTasks } from '@/domain/execution/execution-plan-schema';
import {
  createAdapter,
  withRetry,
  type ModelProvider,
} from '@/services/ai/ai-adapter';
import type { StrategicPlan } from '@/types/organization-charter';
import type {
  ExecutionPlanCompiledTask,
  ExecutionPlanningTrace,
} from '@/types/execution-plan';

function normalizeString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function resolveExecutionPlanProvider():
  | {
      provider: ModelProvider;
      model: string;
    }
  | null {
  const configuredProvider = normalizeString(
    process.env.EXECUTION_PLAN_MODEL_PROVIDER,
  ).toLowerCase();
  const provider =
    configuredProvider === 'gpt' ||
    configuredProvider === 'claude' ||
    configuredProvider === 'gemini' ||
    configuredProvider === 'deepseek' ||
    configuredProvider === 'minimax'
      ? (configuredProvider as ModelProvider)
      : process.env.OPENAI_API_KEY
        ? 'gpt'
        : process.env.ANTHROPIC_API_KEY
          ? 'claude'
          : process.env.DEEPSEEK_API_KEY
            ? 'deepseek'
            : process.env.MINIMAX_API_KEY
              ? 'minimax'
              : process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY
                ? 'gemini'
                : null;

  if (!provider) {
    return null;
  }

  const configuredModel = normalizeString(process.env.EXECUTION_PLAN_MODEL);
  if (configuredModel) {
    return { provider, model: configuredModel };
  }

  switch (provider) {
    case 'gpt':
      return { provider, model: process.env.OPENAI_CHAT_MODEL ?? 'gpt-4o-mini' };
    case 'claude':
      return {
        provider,
        model:
          process.env.ANTHROPIC_CHAT_MODEL ?? 'claude-3-5-sonnet-20241022',
      };
    case 'gemini':
      return { provider, model: process.env.GEMINI_CHAT_MODEL ?? 'gemini-2.0-flash' };
    case 'deepseek':
      return { provider, model: process.env.DEEPSEEK_CHAT_MODEL ?? 'deepseek-chat' };
    case 'minimax':
      return { provider, model: process.env.MINIMAX_CHAT_MODEL ?? 'MiniMax-M2.7' };
  }
}

function extractJsonBlock(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error('Execution planning model returned an empty response');
  }
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) {
    return fenced[1].trim();
  }
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start >= 0 && end > start) {
    return trimmed.slice(start, end + 1);
  }
  return trimmed;
}

function parseExecutionPlanResponse(raw: string): ExecutionPlanCompiledTask[] {
  const jsonBlock = extractJsonBlock(raw);
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonBlock);
  } catch (error) {
    throw new Error(
      `Execution planning model returned invalid JSON: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }

  const payload =
    Array.isArray(parsed)
      ? parsed
      : typeof parsed === 'object' && parsed !== null
        ? (parsed as Record<string, unknown>).compiledTasks ??
          (parsed as Record<string, unknown>).tasks ??
          []
        : [];

  const compiledTasks = parseCompiledTasks(payload);
  if (compiledTasks.length === 0) {
    throw new Error('Execution planning model returned no compiled tasks');
  }
  return compiledTasks;
}

function buildExecutionPlanningPrompt(input: { strategicPlan: StrategicPlan }) {
  const plan = input.strategicPlan;
  const systemPrompt = [
    'You are the execution planning mind of an autonomous AI organization.',
    'Turn the approved strategic plan into a task graph seed for the execution runtime.',
    'Return JSON only. No markdown, commentary, or code fences.',
    'Use the following shape:',
    JSON.stringify(
      {
        compiledTasks: [
          {
            taskKey: 'string',
            taskType: 'analysis | planning | execution | governance',
            executorKind:
              'content_pipeline_run | orchestration_graph_design | research_pipeline | analysis_pipeline | staffing_pipeline | tool_creation_pipeline',
            title: 'string',
            goal: 'string',
            priority: 'high | medium | low',
            inputJson: {},
            terminationConditionJson: {},
            ownerPolicyJson: {
              primaryRole: 'executor',
              fallbackRoleOrder: ['owner', 'reviewer'],
              roles: {
                executor: {
                  requiredCapabilities: ['planning'],
                  optionalCapabilities: ['strategy'],
                },
              },
            },
            dependencies: ['charter_alignment_review'],
          },
        ],
      },
      null,
      2,
    ),
    'Rules:',
    '- Prefer capability-first assignment policy instead of fixed role names.',
    '- Use content_pipeline_run only when the initiative is truly content-production shaped.',
    '- Use orchestration_graph_design for open-ended planning/design tasks.',
    '- Keep dependencies explicit. Every entry in `dependencies` MUST reference either another task in `compiledTasks` or the reserved system task `charter_alignment_review`. Never invent task keys.',
    '- `inputJson` contract per executorKind (fields listed here are required unless marked optional):',
    '    - content_pipeline_run: no required field; optional `strategicPlanId`. Do NOT set `pipelineStage` here — the graph compiler expands this into bind+stage+run nodes automatically.',
    "    - tool_creation_pipeline: inputJson.pipelineStage MUST be one of 'design' | 'build' | 'verify' | 'release'. Produce a design → build → verify (and optional release) chain per tool initiative with explicit dependencies between adjacent stages.",
    '    - research_pipeline / analysis_pipeline / staffing_pipeline: no required field; optional `horizon`, `strategicPlanId`.',
    '    - orchestration_graph_design: no required field; use it when the right downstream executor is not yet known.',
    '- Optional policy hints that apply to any executorKind: `inputJson.estimatedCostCredits` (number) and `inputJson.estimatedRiskScore` (0..1) are evaluated against ownerPolicyJson budget/risk caps at dispatch time. Only include when you can justify the number.',
  ].join('\n');

  const userMessage = JSON.stringify(
    {
      strategicPlan: {
        id: plan.id,
        planningHorizon: plan.planningHorizon,
        summary: plan.summary,
        goals: plan.goals,
        initiatives: plan.initiatives,
        risks: plan.risks,
        assumptions: plan.assumptions,
      },
    },
    null,
    2,
  );

  return { systemPrompt, userMessage };
}

export async function generateExecutionPlanUseCase(input: {
  organizationId: string;
  strategicPlan: StrategicPlan;
}): Promise<ExecutionPlanningTrace> {
  const organizationId = input.organizationId.trim();
  if (!organizationId) {
    throw new Error('Validation failed: organizationId is required');
  }

  const provider = resolveExecutionPlanProvider();
  let compilerMode = 'deterministic_compiler';
  let warnings: string[] = [];
  let compiledTasks: ExecutionPlanCompiledTask[];

  if (!provider) {
    compiledTasks = buildDeterministicCompiledTasksForStrategicPlan({
      strategicPlan: input.strategicPlan,
    });
  } else {
    try {
      const adapter = createAdapter(provider.provider);
      const { systemPrompt, userMessage } = buildExecutionPlanningPrompt({
        strategicPlan: input.strategicPlan,
      });
      const raw = await withRetry(
        () => adapter.chat(systemPrompt, userMessage),
        3,
        300,
      );
      compiledTasks = parseExecutionPlanResponse(raw);
      compilerMode = 'llm_execution_planner';
    } catch (error) {
      warnings = [
        `llm_execution_plan_fallback:${
          error instanceof Error ? error.message : String(error)
        }`,
      ];
      compiledTasks = buildDeterministicCompiledTasksForStrategicPlan({
        strategicPlan: input.strategicPlan,
      });
    }
  }

  const boundTasks = compiledTasks.map((task) => ({
    ...task,
    inputJson: {
      ...(task.inputJson ?? {}),
      strategicPlanId: input.strategicPlan.id,
    },
  }));

  return buildExecutionPlanningTraceFromCompiledTasks({
    strategicPlan: input.strategicPlan,
    compiledTasks: boundTasks,
    compilerMode,
    warnings,
    ...(provider ? { modelMetadata: provider } : {}),
  });
}
