import { beforeEach, describe, expect, it, vi } from 'vitest';
import { executeByTaskExecutor } from './task-executors';

const mockSubmitTaskRunJobUseCase = vi.hoisted(() => vi.fn());
const mockResolveOrchestrationTaskAssigneeUseCase = vi.hoisted(() => vi.fn());

vi.mock('@/application/execution/submit-task-run-job', () => ({
  submitTaskRunJobUseCase: mockSubmitTaskRunJobUseCase,
}));

vi.mock('@/application/execution/resolve-execution-task-assignee', () => ({
  resolveOrchestrationTaskAssigneeUseCase: mockResolveOrchestrationTaskAssigneeUseCase,
}));

describe('executeByTaskExecutor', () => {
  beforeEach(() => {
    mockSubmitTaskRunJobUseCase.mockReset();
    mockResolveOrchestrationTaskAssigneeUseCase.mockReset();
  });

  it('completes orchestration_graph_design task via plugin', async () => {
    const repository = {
      updateTaskStatus: vi.fn().mockResolvedValue(undefined),
    };

    const result = await executeByTaskExecutor({
      organizationId: 'org-1',
      requestedByUserId: 'user-1',
      task: {
        id: 'task-1',
        executorKind: 'orchestration_graph_design',
        inputJson: {},
        ownerPolicyJson: {},
      } as never,
      repository: repository as never,
    });

    expect(repository.updateTaskStatus).toHaveBeenCalled();
    expect(result).toMatchObject({
      taskId: 'task-1',
      status: 'completed',
      executor: 'orchestration_graph_design',
    });
  });

  it('records assignment decision log for workflow pipeline executor', async () => {
    mockResolveOrchestrationTaskAssigneeUseCase.mockResolvedValue({
      assigneeId: 'employee-1',
      strategy: 'assignment_policy_capability_score',
      assignmentRole: 'executor',
      selectionReason: 'selected by capability policy',
      decisionContext: { selectedCapability: 'ethics' },
    });
    mockSubmitTaskRunJobUseCase.mockResolvedValue({
      ok: true,
      body: { job: { id: 'job-1' } },
    });

    const repository = {
      recordTaskAssignment: vi.fn().mockResolvedValue(undefined),
      markTaskQueued: vi.fn().mockResolvedValue(undefined),
    };

    await executeByTaskExecutor({
      organizationId: 'org-1',
      requestedByUserId: 'user-1',
      task: {
        id: 'task-2',
        executorKind: 'content_pipeline_run',
        inputJson: {},
        ownerPolicyJson: { preferredCapabilities: ['ethics'] },
      } as never,
      repository: repository as never,
    });

    expect(repository.markTaskQueued).toHaveBeenCalledWith(
      'task-2',
      expect.objectContaining({
        taskRunJobId: 'job-1',
        assignmentDecisionLog: expect.objectContaining({
          selectedAssigneeId: 'employee-1',
          strategy: 'assignment_policy_capability_score',
          assignmentRole: 'executor',
          decisionContext: { selectedCapability: 'ethics' },
        }),
      }),
    );
  });

  it('completes content_pipeline_stage without assignee or workflow job', async () => {
    const repository = {
      updateTaskStatus: vi.fn().mockResolvedValue(undefined),
    };

    const result = await executeByTaskExecutor({
      organizationId: 'org-1',
      requestedByUserId: 'user-1',
      task: {
        id: 'task-stage',
        orchestrationGraphId: 'og-1',
        executorKind: 'content_pipeline_stage',
        inputJson: { pipelineStage: 'topic' },
        ownerPolicyJson: {},
      } as never,
      repository: repository as never,
    });

    expect(repository.updateTaskStatus).toHaveBeenCalledWith({
      taskId: 'task-stage',
      status: 'completed',
      outputJson: expect.objectContaining({
        executor: 'content_pipeline_stage',
        pipelineStage: 'topic',
      }),
    });
    expect(result).toMatchObject({
      taskId: 'task-stage',
      status: 'completed',
      pipelineStage: 'topic',
    });
  });

  it('completes content_pipeline_bind without assignee or workflow job', async () => {
    const repository = {
      updateTaskStatus: vi.fn().mockResolvedValue(undefined),
    };

    const result = await executeByTaskExecutor({
      organizationId: 'org-1',
      requestedByUserId: 'user-1',
      task: {
        id: 'task-bind',
        executorKind: 'content_pipeline_bind',
        inputJson: {},
        ownerPolicyJson: {},
      } as never,
      repository: repository as never,
    });

    expect(mockResolveOrchestrationTaskAssigneeUseCase).not.toHaveBeenCalled();
    expect(mockSubmitTaskRunJobUseCase).not.toHaveBeenCalled();
    expect(repository.updateTaskStatus).toHaveBeenCalledWith({
      taskId: 'task-bind',
      status: 'completed',
      outputJson: expect.objectContaining({
        executor: 'content_pipeline_bind',
      }),
    });
    expect(result).toMatchObject({
      taskId: 'task-bind',
      status: 'completed',
    });
  });

  it('completes tool_creation_pipeline design stage synchronously without task job', async () => {
    mockResolveOrchestrationTaskAssigneeUseCase.mockResolvedValue(null);
    const repository = {
      updateTaskStatus: vi.fn().mockResolvedValue(undefined),
      recordTaskAssignment: vi.fn(),
    };

    const result = await executeByTaskExecutor({
      organizationId: 'org-1',
      requestedByUserId: 'user-1',
      task: {
        id: 'task-tool',
        orchestrationGraphId: 'og-1',
        executorKind: 'tool_creation_pipeline',
        inputJson: { pipelineStage: 'design' },
        ownerPolicyJson: {},
      } as never,
      repository: repository as never,
    });

    expect(mockSubmitTaskRunJobUseCase).not.toHaveBeenCalled();
    expect(repository.updateTaskStatus).toHaveBeenCalled();
    expect(result).toMatchObject({
      taskId: 'task-tool',
      status: 'completed',
      phaseDetail: 'design',
    });
  });
});
