import { beforeEach, describe, expect, it, vi } from 'vitest';

import { generateExecutionPlanUseCase } from './generate-execution-plan';

describe('generateExecutionPlanUseCase', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.restoreAllMocks();
    process.env = {
      ...originalEnv,
      OPENAI_API_KEY: '',
      ANTHROPIC_API_KEY: '',
      DEEPSEEK_API_KEY: '',
      GOOGLE_API_KEY: '',
      GEMINI_API_KEY: '',
      EXECUTION_PLAN_MODEL_PROVIDER: '',
      EXECUTION_PLAN_MODEL: '',
    };
  });

  it('falls back to deterministic execution planning without creating workflows in the planning trace', async () => {
    const trace = await generateExecutionPlanUseCase({
      organizationId: 'org-1',
      strategicPlan: {
        id: 'plan-1',
        organizationId: 'org-1',
        charterVersionId: 'charter-v1',
        planningHorizon: '30d',
        status: 'approved',
        summary: 'Plan summary',
        goals: [],
        initiatives: [
          {
            title: 'Launch content publishing sprint',
            rationale: 'Create the first autonomous content loop',
            horizon: '30d',
          },
        ],
        risks: [],
        assumptions: [],
        generatedAt: '2026-04-01T00:00:00.000Z',
        updatedAt: '2026-04-01T00:00:00.000Z',
      },
    });

    expect(trace.deliberation.selectedExecutionModel).toBe(
      'deterministic_execution_plan',
    );
    expect(trace.finalDecision.compiledTasks?.[0]).toMatchObject({
      executorKind: 'content_pipeline_run',
      inputJson: {
        strategicPlanId: 'plan-1',
      },
    });
    expect(
      (trace.finalDecision.compiledTasks?.[0]?.inputJson as Record<string, unknown>)?.workflowId,
    ).toBeUndefined();
  });

  it('deterministic planning expands tool initiatives into design/build/verify tasks', async () => {
    const trace = await generateExecutionPlanUseCase({
      organizationId: 'org-1',
      strategicPlan: {
        id: 'plan-tool',
        organizationId: 'org-1',
        charterVersionId: 'charter-v1',
        planningHorizon: '30d',
        status: 'approved',
        summary: 'Plan summary',
        goals: [],
        initiatives: [
          {
            title: 'Ship internal MCP tool',
            rationale: 'Add an SDK and plugin surface for agents',
            horizon: '14d',
          },
        ],
        risks: [],
        assumptions: [],
        generatedAt: '2026-04-01T00:00:00.000Z',
        updatedAt: '2026-04-01T00:00:00.000Z',
      },
    });

    const tasks = trace.finalDecision.compiledTasks ?? [];
    expect(tasks).toHaveLength(4);
    expect(tasks.map((t) => (t.inputJson as Record<string, unknown>).pipelineStage)).toEqual([
      'design',
      'build',
      'verify',
      'release',
    ]);
    expect(tasks.every((t) => t.executorKind === 'tool_creation_pipeline')).toBe(true);
  });
});
