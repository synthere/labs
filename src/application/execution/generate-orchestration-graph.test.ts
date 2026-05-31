import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { OrganizationCharterRepository } from '@/infrastructure/db/supabase/repositories/organization-charter-repository';
import type { OrchestrationGraphRepository } from '@/infrastructure/db/supabase/repositories/orchestration-graph-repository';
import type { ExecutionPlanningTrace } from '@/types/execution-plan';

const mockGenerateExecutionPlanUseCase = vi.hoisted(() => vi.fn());

vi.mock('@/application/planning/generate-execution-plan', () => ({
  generateExecutionPlanUseCase: mockGenerateExecutionPlanUseCase,
}));

vi.mock('@/infrastructure/db/supabase/repositories/orchestration-graph-repository', () => ({
  OrchestrationGraphRepository: vi.fn(),
}));

vi.mock(
  '@/infrastructure/db/supabase/repositories/organization-charter-repository',
  () => ({
    OrganizationCharterRepository: vi.fn(),
  }),
);

import { generateOrchestrationGraphUseCase } from './generate-orchestration-graph';

describe('generateOrchestrationGraphUseCase', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockGenerateExecutionPlanUseCase.mockReset();
  });

  it('requires an approved strategic plan before generating execution', async () => {
    const charterRepository = {
      getLatestApprovedStrategicPlan: vi.fn().mockResolvedValue(null),
    } as unknown as OrganizationCharterRepository;

    const graphRepository = {} as OrchestrationGraphRepository;

    await expect(
      generateOrchestrationGraphUseCase({
        organizationId: 'org-1',
        charterRepository,
        graphRepository,
      }),
    ).rejects.toThrow('approved strategic plan');
  });

  it('compiles execution tasks from planning trace tasks with structured assignment policy and no pre-bound assignments', async () => {
    const charterRepository = {
      getLatestApprovedStrategicPlan: vi.fn().mockResolvedValue({
        id: 'plan-1',
        organizationId: 'org-1',
        charterVersionId: 'charter-v1',
        planningHorizon: '30d',
        status: 'approved',
        summary: 'plan summary',
        goals: [],
        initiatives: [
          { title: 'Ship autonomous intake', rationale: 'Increase organization throughput', horizon: '2w' },
        ],
        risks: [],
        assumptions: [],
        generatedAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      }),
    } as unknown as OrganizationCharterRepository;

    const graphRepository = {
      createGraph: vi.fn().mockResolvedValue({
        graph: { id: 'graph-1' },
        tasks: [],
      }),
    } as unknown as OrchestrationGraphRepository;

    const planningTrace: ExecutionPlanningTrace = {
      inputSnapshot: { strategicPlanId: 'plan-1' },
      deliberation: { selectedExecutionModel: 'llm_execution_plan' },
      critic: { passed: true, warnings: [] },
      finalDecision: {
        compilerMode: 'llm_execution_planner',
        accepted: true,
        compiledTasks: [
          {
            taskKey: 'initiative_1_ship_autonomous_intake',
            taskType: 'execution',
            executorKind: 'content_pipeline_run',
            title: 'Ship autonomous intake',
            goal: 'Increase organization throughput',
            priority: 'high',
            inputJson: { workflowId: 'wf-created-1', strategicPlanId: 'plan-1' },
            ownerPolicyJson: {
              primaryRole: 'executor',
              fallbackRoleOrder: ['owner'],
              roles: {
                executor: {
                  requiredCapabilities: ['writing'],
                  optionalCapabilities: ['planning'],
                },
              },
            },
            dependencies: ['charter_alignment_review'],
          },
        ],
      },
    };

    await generateOrchestrationGraphUseCase({
      organizationId: 'org-1',
      planningTrace,
      charterRepository,
      graphRepository,
    });

    const createGraphInput = (graphRepository.createGraph as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0];
    const bindTask = createGraphInput.tasks.find(
      (task: { executorKind?: string }) => task.executorKind === 'content_pipeline_bind',
    );
    expect(bindTask?.taskKey).toBe('initiative_1_ship_autonomous_intake__content_pipeline_bind');
    expect(bindTask?.dependencies).toEqual(['charter_alignment_review']);

    const initiativeTask = createGraphInput.tasks.find(
      (task: { executorKind?: string }) => task.executorKind === 'content_pipeline_run',
    );
    expect(initiativeTask).toBeTruthy();
    expect(
      createGraphInput.tasks.find(
        (t: { taskKey?: string }) =>
          t.taskKey === 'initiative_1_ship_autonomous_intake__stage_topic',
      )?.executorKind,
    ).toBe('content_pipeline_stage');
    expect(initiativeTask?.dependencies).toEqual([
      'initiative_1_ship_autonomous_intake__stage_visual',
    ]);
    expect(initiativeTask.inputJson).toMatchObject({ workflowId: 'wf-created-1', strategicPlanId: 'plan-1' });
    expect(createGraphInput.tasks.some((task: { taskKey: string }) => task.taskKey === 'content_pipeline')).toBe(false);

    expect(initiativeTask.ownerPolicyJson).toEqual({
      primaryRole: 'executor',
      fallbackRoleOrder: ['owner'],
      roles: {
        executor: {
          requiredCapabilities: ['writing'],
          optionalCapabilities: ['planning'],
        },
      },
    });
    expect(initiativeTask.assignments).toEqual([]);

    const charterTask = createGraphInput.tasks.find((task: { taskKey: string }) => task.taskKey === 'charter_alignment_review');
    expect(charterTask?.ownerPolicyJson).toEqual({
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
    });
    expect(charterTask?.assignments).toEqual([]);

    const govTask = createGraphInput.tasks.find((task: { taskKey: string }) => task.taskKey === 'governance_watch');
    expect(govTask?.ownerPolicyJson).toEqual({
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
    });
    expect(govTask?.assignments).toEqual([]);

    for (const task of createGraphInput.tasks as Array<{ assignments?: unknown[] }>) {
      expect(task.assignments ?? []).toEqual([]);
    }
  });

  it('rewrites dependencies pointing to unknown taskKeys to charter_alignment_review', async () => {
    const charterRepository = {
      getLatestApprovedStrategicPlan: vi.fn().mockResolvedValue({
        id: 'plan-2',
        organizationId: 'org-2',
        charterVersionId: 'charter-v2',
        planningHorizon: '30d',
        status: 'approved',
        summary: 'plan summary',
        goals: [],
        initiatives: [
          { title: 'Research opportunity', rationale: 'Discover new angle', horizon: '2w' },
        ],
        risks: [],
        assumptions: [],
        generatedAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      }),
    } as unknown as OrganizationCharterRepository;

    const graphRepository = {
      createGraph: vi.fn().mockResolvedValue({ graph: { id: 'graph-2' }, tasks: [] }),
    } as unknown as OrchestrationGraphRepository;

    const planningTrace: ExecutionPlanningTrace = {
      inputSnapshot: { strategicPlanId: 'plan-2' },
      deliberation: { selectedExecutionModel: 'llm_execution_plan' },
      critic: { passed: true, warnings: [] },
      finalDecision: {
        compilerMode: 'llm_execution_planner',
        accepted: true,
        compiledTasks: [
          {
            taskKey: 'research_a',
            taskType: 'execution',
            executorKind: 'research_pipeline',
            title: 'Research A',
            goal: 'Explore',
            priority: 'high',
            inputJson: {},
            ownerPolicyJson: {},
            dependencies: ['charter_alignment_review', 'nonexistent_ghost_task'],
          },
          {
            taskKey: 'analysis_b',
            taskType: 'execution',
            executorKind: 'analysis_pipeline',
            title: 'Analysis B',
            goal: 'Analyze',
            priority: 'medium',
            inputJson: {},
            ownerPolicyJson: {},
            dependencies: ['research_a', 'other_phantom'],
          },
          {
            taskKey: 'staffing_c',
            taskType: 'planning',
            executorKind: 'staffing_pipeline',
            title: 'Staffing C',
            goal: 'Staff',
            priority: 'low',
            inputJson: {},
            ownerPolicyJson: {},
            dependencies: ['phantom_1', 'phantom_2'],
          },
        ],
      },
    };

    await generateOrchestrationGraphUseCase({
      organizationId: 'org-2',
      planningTrace,
      charterRepository,
      graphRepository,
    });

    const createGraphInput = (graphRepository.createGraph as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0];

    const researchA = createGraphInput.tasks.find((t: { taskKey: string }) => t.taskKey === 'research_a');
    expect(researchA?.dependencies).toEqual(['charter_alignment_review']);

    const analysisB = createGraphInput.tasks.find((t: { taskKey: string }) => t.taskKey === 'analysis_b');
    expect(analysisB?.dependencies).toEqual(['research_a']);

    // When ALL deps are unknown, fallback to charter_alignment_review rather than leaving the task orphaned.
    const staffingC = createGraphInput.tasks.find((t: { taskKey: string }) => t.taskKey === 'staffing_c');
    expect(staffingC?.dependencies).toEqual(['charter_alignment_review']);
  });
});
