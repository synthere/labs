import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockListGovernanceEventsUseCase = vi.hoisted(() => vi.fn());

vi.mock('@/application/governance/list-governance-events', () => ({
  listGovernanceEventsUseCase: mockListGovernanceEventsUseCase,
}));

import { runGovernanceReviewTaskUseCase } from './run-governance-review-task';
import type { OrchestrationTaskNode } from '@/types/orchestration-graph';

function buildTask(): OrchestrationTaskNode {
  return {
    id: 'task-1',
    orchestrationGraphId: 'graph-1',
    taskKey: 'governance_watch',
    taskType: 'governance',
    executorKind: 'governance_review',
    title: 'Watch',
    goal: 'Observe governance state',
    priority: 'medium',
    status: 'pending',
    inputJson: {},
    outputJson: {},
    terminationConditionJson: {},
    ownerPolicyJson: {},
    createdAt: '2026-03-24T00:00:00.000Z',
    updatedAt: '2026-03-24T00:00:00.000Z',
    dependencies: [],
    assignments: [],
  };
}

describe('runGovernanceReviewTaskUseCase', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('summarizes open and blocking governance events', async () => {
    mockListGovernanceEventsUseCase.mockResolvedValue([
      { eventType: 'risk.one', status: 'open', severity: 'high' },
      { eventType: 'risk.two', status: 'acknowledged', severity: 'warning' },
      { eventType: 'risk.three', status: 'resolved', severity: 'critical' },
    ]);

    const repository = {
      updateTaskStatus: vi.fn().mockResolvedValue(undefined),
    };

    const result = await runGovernanceReviewTaskUseCase({
      organizationId: 'org-1',
      task: buildTask(),
      repository: repository as never,
    });

    expect(result).toEqual({
      taskId: 'task-1',
      status: 'completed',
      openEventCount: 2,
      blockingEventCount: 1,
    });
    expect(repository.updateTaskStatus).toHaveBeenCalledWith(
      expect.objectContaining({ taskId: 'task-1', status: 'completed' }),
    );
  });
});
