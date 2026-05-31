import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockCreateGovernanceEventUseCase = vi.hoisted(() => vi.fn());

vi.mock('@/application/governance/create-governance-event', () => ({
  createGovernanceEventUseCase: mockCreateGovernanceEventUseCase,
}));

import { runCharterReviewTaskUseCase } from './run-charter-review-task';
import type { OrchestrationTaskNode } from '@/types/orchestration-graph';

function buildTask(overrides?: Partial<OrchestrationTaskNode>): OrchestrationTaskNode {
  return {
    id: 'task-1',
    orchestrationGraphId: 'graph-1',
    taskKey: 'charter_alignment_review',
    taskType: 'analysis',
    executorKind: 'charter_review',
    title: 'Review',
    goal: 'Check alignment',
    priority: 'high',
    status: 'pending',
    inputJson: { strategicPlanId: 'plan-1', charterVersionId: 'charter-v1' },
    outputJson: {},
    terminationConditionJson: {},
    ownerPolicyJson: {},
    createdAt: '2026-03-24T00:00:00.000Z',
    updatedAt: '2026-03-24T00:00:00.000Z',
    dependencies: [],
    assignments: [],
    ...overrides,
  };
}

describe('runCharterReviewTaskUseCase', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('completes when charter and plan remain aligned', async () => {
    const graphRepository = {
      updateTaskStatus: vi.fn().mockResolvedValue(undefined),
    };
    const charterRepository = {
      getCurrentCharter: vi.fn().mockResolvedValue({
        currentVersion: { id: 'charter-v1' },
      }),
      getLatestStrategicPlan: vi.fn().mockResolvedValue({
        id: 'plan-1',
        charterVersionId: 'charter-v1',
      }),
    };

    const result = await runCharterReviewTaskUseCase({
      organizationId: 'org-1',
      requestedByUserId: 'user-1',
      task: buildTask(),
      graphRepository: graphRepository as never,
      charterRepository: charterRepository as never,
    });

    expect(result).toEqual({
      taskId: 'task-1',
      status: 'completed',
      alignment: 'aligned',
    });
    expect(graphRepository.updateTaskStatus).toHaveBeenCalledWith(
      expect.objectContaining({ taskId: 'task-1', status: 'completed' }),
    );
    expect(mockCreateGovernanceEventUseCase).not.toHaveBeenCalled();
  });

  it('fails and raises governance when drift is detected', async () => {
    const graphRepository = {
      updateTaskStatus: vi.fn().mockResolvedValue(undefined),
    };
    const charterRepository = {
      getCurrentCharter: vi.fn().mockResolvedValue({
        currentVersion: { id: 'charter-v2' },
      }),
      getLatestStrategicPlan: vi.fn().mockResolvedValue({
        id: 'plan-2',
        charterVersionId: 'charter-v2',
      }),
    };

    const result = await runCharterReviewTaskUseCase({
      organizationId: 'org-1',
      requestedByUserId: 'user-1',
      task: buildTask(),
      graphRepository: graphRepository as never,
      charterRepository: charterRepository as never,
    });

    expect(result).toEqual({
      taskId: 'task-1',
      status: 'failed',
      alignment: 'drifted',
    });
    expect(mockCreateGovernanceEventUseCase).toHaveBeenCalledTimes(1);
    expect(graphRepository.updateTaskStatus).toHaveBeenCalledWith(
      expect.objectContaining({ taskId: 'task-1', status: 'failed' }),
    );
  });
});
