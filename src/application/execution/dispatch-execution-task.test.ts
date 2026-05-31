import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockExecuteByTaskExecutor = vi.hoisted(() => vi.fn());
const mockTriggerAutoRecruitment = vi.hoisted(() => vi.fn());
const mockCreateGovernanceEventUseCase = vi.hoisted(() => vi.fn());
const mockListByOrganization = vi.hoisted(() => vi.fn());
const mockResolveEvent = vi.hoisted(() => vi.fn());
const mockGetLatestGraph = vi.hoisted(() => vi.fn());

vi.mock('@/application/execution/task-executors', () => ({
  executeByTaskExecutor: mockExecuteByTaskExecutor,
}));

vi.mock('@/application/recruitment/trigger-auto-recruitment-on-assignee-failure', () => ({
  triggerAutoRecruitmentOnAssigneeFailureUseCase: mockTriggerAutoRecruitment,
}));

vi.mock('@/application/execution/run-charter-review-task', () => ({
  runCharterReviewTaskUseCase: vi.fn(),
}));

vi.mock('@/application/execution/run-governance-review-task', () => ({
  runGovernanceReviewTaskUseCase: vi.fn(),
}));

vi.mock('@/application/governance/create-governance-event', () => ({
  createGovernanceEventUseCase: mockCreateGovernanceEventUseCase,
}));

vi.mock('@/infrastructure/db/supabase/repositories/governance-event-repository', () => ({
  GovernanceEventRepository: vi.fn().mockImplementation(() => ({
    listByOrganization: mockListByOrganization,
    resolveEvent: mockResolveEvent,
  })),
}));

vi.mock('@/infrastructure/db/supabase/repositories/orchestration-graph-repository', () => ({
  OrchestrationGraphRepository: vi.fn().mockImplementation(() => ({
    getLatestGraph: mockGetLatestGraph,
  })),
}));

import { dispatchOrchestrationTaskUseCase } from './dispatch-execution-task';

describe('dispatchOrchestrationTaskUseCase - failure classification', () => {
  beforeEach(() => {
    mockExecuteByTaskExecutor.mockReset();
    mockTriggerAutoRecruitment.mockReset();
    mockCreateGovernanceEventUseCase.mockReset();
    mockListByOrganization.mockReset();
    mockListByOrganization.mockResolvedValue([]);
    mockResolveEvent.mockReset();
    mockGetLatestGraph.mockReset();
  });

  const buildRepository = (
    task: Record<string, unknown>,
    overrides: Record<string, unknown> = {},
  ) => ({
    getLatestGraph: vi.fn().mockResolvedValue({
      tasks: [task],
    }),
    claimTaskForDispatch: vi.fn().mockResolvedValue(true),
    updateTaskStatus: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  });

  it('does NOT trigger auto recruitment when failure is validation_failed', async () => {
    const task = {
      id: 'task-1',
      title: 'Ship MCP tool',
      status: 'pending',
      executorKind: 'tool_creation_pipeline',
      inputJson: {},
      ownerPolicyJson: {},
    };
    const repository = buildRepository(task);
    mockExecuteByTaskExecutor.mockRejectedValue(
      new Error('Execution task is missing or invalid pipelineStage for tool_creation_pipeline'),
    );

    await expect(
      dispatchOrchestrationTaskUseCase({
        organizationId: 'org-1',
        taskId: 'task-1',
        repository: repository as never,
      }),
    ).rejects.toThrow(/pipelineStage/);

    expect(mockTriggerAutoRecruitment).not.toHaveBeenCalled();
    expect(mockCreateGovernanceEventUseCase).toHaveBeenCalledWith(
      expect.objectContaining({
        detailsJson: expect.objectContaining({ failureCode: 'validation_failed' }),
      }),
    );
  });

  it('DOES trigger auto recruitment when failure is assignment_missing', async () => {
    const task = {
      id: 'task-2',
      title: 'Ship MCP tool',
      status: 'pending',
      executorKind: 'tool_creation_pipeline',
      inputJson: { pipelineStage: 'build' },
      ownerPolicyJson: {},
    };
    const repository = buildRepository(task);
    mockExecuteByTaskExecutor.mockRejectedValue(
      new Error('Execution task has no autonomous assignee'),
    );
    mockTriggerAutoRecruitment.mockResolvedValue(undefined);

    await expect(
      dispatchOrchestrationTaskUseCase({
        organizationId: 'org-1',
        taskId: 'task-2',
        repository: repository as never,
      }),
    ).rejects.toThrow(/autonomous assignee/);

    expect(mockTriggerAutoRecruitment).toHaveBeenCalledTimes(1);
    expect(mockCreateGovernanceEventUseCase).toHaveBeenCalledWith(
      expect.objectContaining({
        detailsJson: expect.objectContaining({ failureCode: 'assignment_missing' }),
      }),
    );
  });

  it('aborts dispatch when concurrent claim loses the race', async () => {
    const task = {
      id: 'task-3',
      title: 'Ship MCP tool',
      status: 'pending',
      executorKind: 'tool_creation_pipeline',
      inputJson: { pipelineStage: 'design' },
      ownerPolicyJson: {},
    };
    const repository = buildRepository(task, {
      claimTaskForDispatch: vi.fn().mockResolvedValue(false),
    });

    await expect(
      dispatchOrchestrationTaskUseCase({
        organizationId: 'org-1',
        taskId: 'task-3',
        repository: repository as never,
      }),
    ).rejects.toThrow(/not claimed/);

    expect(mockExecuteByTaskExecutor).not.toHaveBeenCalled();
    expect(mockTriggerAutoRecruitment).not.toHaveBeenCalled();
    expect(mockCreateGovernanceEventUseCase).not.toHaveBeenCalled();
  });

  it('releases claim back to failed status when executor throws', async () => {
    const task = {
      id: 'task-4',
      title: 'Ship MCP tool',
      status: 'pending',
      executorKind: 'tool_creation_pipeline',
      inputJson: { pipelineStage: 'design' },
      ownerPolicyJson: {},
    };
    const updateTaskStatus = vi.fn().mockResolvedValue(undefined);
    const repository = buildRepository(task, { updateTaskStatus });
    mockExecuteByTaskExecutor.mockRejectedValue(
      new Error('Execution task is missing or invalid pipelineStage for tool_creation_pipeline'),
    );

    await expect(
      dispatchOrchestrationTaskUseCase({
        organizationId: 'org-1',
        taskId: 'task-4',
        repository: repository as never,
      }),
    ).rejects.toThrow(/pipelineStage/);

    expect(updateTaskStatus).toHaveBeenCalledWith({
      taskId: 'task-4',
      status: 'failed',
    });
  });
});
