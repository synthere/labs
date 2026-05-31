import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase/workflow-db-context', () => ({
  runWithWorkflowDbClientAsync: async (_client: unknown, fn: () => Promise<unknown>) => fn(),
}));

vi.mock('@/lib/supabase/integration-clients', () => ({
  createInternalWorkerSupabaseClient: vi.fn().mockResolvedValue({}),
}));

const mockDispatchOrchestrationTaskUseCase = vi.hoisted(() => vi.fn());
const MockOrchestrationGraphRepository = vi.hoisted(() => vi.fn());

vi.mock('@/application/execution/dispatch-execution-task', () => ({
  dispatchOrchestrationTaskUseCase: mockDispatchOrchestrationTaskUseCase,
}));

vi.mock('@/infrastructure/db/supabase/repositories/orchestration-graph-repository', () => ({
  OrchestrationGraphRepository: MockOrchestrationGraphRepository,
}));

import { drainOrchestrationGraphTasksUseCase } from './drain-orchestration-graph-tasks';

describe('drainOrchestrationGraphTasksUseCase', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('dispatches only ready pending tasks', async () => {
    const repository = {
      listActiveGraphIds: vi.fn().mockResolvedValue(['graph-1']),
      getGraphById: vi.fn().mockResolvedValue({
        graph: { id: 'graph-1', organizationId: 'org-1' },
        tasks: [
          {
            id: 'task-completed',
            status: 'completed',
            dependencies: [],
          },
          {
            id: 'task-ready',
            status: 'pending',
            dependencies: ['task-completed'],
          },
          {
            id: 'task-blocked',
            status: 'pending',
            dependencies: ['task-missing'],
          },
        ],
      }),
    };

    MockOrchestrationGraphRepository.mockImplementation(() => repository);
    mockDispatchOrchestrationTaskUseCase.mockResolvedValue(undefined);

    const result = await drainOrchestrationGraphTasksUseCase(5);

    expect(mockDispatchOrchestrationTaskUseCase).toHaveBeenCalledTimes(1);
    expect(mockDispatchOrchestrationTaskUseCase).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: 'org-1',
        taskId: 'task-ready',
        repository,
        requestedByUserId: expect.any(String),
      }),
    );
    expect(result).toEqual({
      ok: true,
      processed: 1,
      dispatched: 1,
      failed: 0,
      tasks: [{ taskId: 'task-ready', orchestrationGraphId: 'graph-1', status: 'dispatched' }],
    });
  });

  it('dispatches ready failed tasks when cooldown expired', async () => {
    const repository = {
      listActiveGraphIds: vi.fn().mockResolvedValue(['graph-1']),
      getGraphById: vi.fn().mockResolvedValue({
        graph: { id: 'graph-1', organizationId: 'org-1' },
        tasks: [
          {
            id: 'task-completed',
            status: 'completed',
            dependencies: [],
          },
          {
            id: 'task-failed-ready',
            status: 'failed',
            dependencies: ['task-completed'],
            outputJson: {
              // older than cooldown => eligible
              syncedAt: new Date(Date.now() - 20_000).toISOString(),
              queuedAt: new Date(Date.now() - 30_000).toISOString(),
            },
            updatedAt: new Date(Date.now() - 20_000).toISOString(),
          },
        ],
      }),
    };

    MockOrchestrationGraphRepository.mockImplementation(() => repository);
    mockDispatchOrchestrationTaskUseCase.mockResolvedValue(undefined);

    const cooldownMs = 10_000;
    const result = await drainOrchestrationGraphTasksUseCase(5, { failedTaskCooldownMs: cooldownMs });

    expect(mockDispatchOrchestrationTaskUseCase).toHaveBeenCalledTimes(1);
    expect(mockDispatchOrchestrationTaskUseCase).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: 'org-1',
        taskId: 'task-failed-ready',
        repository,
        requestedByUserId: expect.any(String),
      }),
    );
    expect(result).toEqual({
      ok: true,
      processed: 1,
      dispatched: 1,
      failed: 0,
      tasks: [{ taskId: 'task-failed-ready', orchestrationGraphId: 'graph-1', status: 'dispatched' }],
    });
  });

  it('skips failed tasks when cooldown not expired', async () => {
    const repository = {
      listActiveGraphIds: vi.fn().mockResolvedValue(['graph-1']),
      getGraphById: vi.fn().mockResolvedValue({
        graph: { id: 'graph-1', organizationId: 'org-1' },
        tasks: [
          {
            id: 'task-completed',
            status: 'completed',
            dependencies: [],
          },
          {
            id: 'task-failed-cooldown',
            status: 'failed',
            dependencies: ['task-completed'],
            outputJson: {
              // within cooldown => ineligible
              syncedAt: new Date(Date.now() - 1_000).toISOString(),
              queuedAt: new Date(Date.now() - 1_500).toISOString(),
            },
            updatedAt: new Date(Date.now() - 1_000).toISOString(),
          },
        ],
      }),
    };

    MockOrchestrationGraphRepository.mockImplementation(() => repository);
    mockDispatchOrchestrationTaskUseCase.mockResolvedValue(undefined);

    const cooldownMs = 10_000;
    const result = await drainOrchestrationGraphTasksUseCase(5, { failedTaskCooldownMs: cooldownMs });

    expect(mockDispatchOrchestrationTaskUseCase).toHaveBeenCalledTimes(0);
    expect(result).toEqual({
      ok: true,
      processed: 0,
      dispatched: 0,
      failed: 0,
      tasks: [],
    });
  });

  it('redispatches stale queued tasks whose lease has expired', async () => {
    const staleUpdatedAt = new Date(Date.now() - 30 * 60_000).toISOString();
    const repository = {
      listActiveGraphIds: vi.fn().mockResolvedValue(['graph-1']),
      getGraphById: vi.fn().mockResolvedValue({
        graph: { id: 'graph-1', organizationId: 'org-1' },
        tasks: [
          {
            id: 'task-stuck-queued',
            status: 'queued',
            dependencies: [],
            outputJson: {},
            updatedAt: staleUpdatedAt,
          },
          {
            id: 'task-fresh-queued',
            status: 'queued',
            dependencies: [],
            outputJson: {},
            updatedAt: new Date().toISOString(),
          },
        ],
      }),
    };

    MockOrchestrationGraphRepository.mockImplementation(() => repository);
    mockDispatchOrchestrationTaskUseCase.mockResolvedValue(undefined);

    const result = await drainOrchestrationGraphTasksUseCase(5, {
      staleQueuedMs: 5 * 60_000,
    });

    expect(mockDispatchOrchestrationTaskUseCase).toHaveBeenCalledTimes(1);
    expect(mockDispatchOrchestrationTaskUseCase).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: 'org-1',
        taskId: 'task-stuck-queued',
      }),
    );
    expect(result).toMatchObject({
      ok: true,
      processed: 1,
      dispatched: 1,
      tasks: [{ taskId: 'task-stuck-queued', status: 'dispatched' }],
    });
  });
});
