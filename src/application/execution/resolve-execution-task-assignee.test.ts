import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockFindEmployeesByCapabilityTag = vi.hoisted(() => vi.fn());
const mockResolveCoordinatorForOrg = vi.hoisted(() => vi.fn());
const mockResolveExplorerForOrg = vi.hoisted(() => vi.fn());
const mockResolveGuardianForOrg = vi.hoisted(() => vi.fn());
const mockResolveMentorForOrg = vi.hoisted(() => vi.fn());
const mockResolveStewardForOrg = vi.hoisted(() => vi.fn());

vi.mock('@/services/organization/role-management', () => ({
  findEmployeesByCapabilityTag: mockFindEmployeesByCapabilityTag,
  resolveCoordinatorForOrg: mockResolveCoordinatorForOrg,
  resolveExplorerForOrg: mockResolveExplorerForOrg,
  resolveGuardianForOrg: mockResolveGuardianForOrg,
  resolveMentorForOrg: mockResolveMentorForOrg,
  resolveStewardForOrg: mockResolveStewardForOrg,
}));

import { resolveOrchestrationTaskAssigneeUseCase } from './resolve-execution-task-assignee';
import type { OrchestrationTaskNode } from '@/types/orchestration-graph';

function buildTask(overrides?: Partial<OrchestrationTaskNode>): OrchestrationTaskNode {
  return {
    id: 'task-1',
    orchestrationGraphId: 'graph-1',
    taskKey: 'content_pipeline',
    taskType: 'execution',
    executorKind: 'content_pipeline_run',
    title: 'Run pipeline',
    goal: 'Execute',
    priority: 'high',
    status: 'pending',
    inputJson: {},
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

describe('resolveOrchestrationTaskAssigneeUseCase', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFindEmployeesByCapabilityTag.mockResolvedValue([]);
    mockResolveCoordinatorForOrg.mockResolvedValue(null);
    mockResolveExplorerForOrg.mockResolvedValue(null);
    mockResolveGuardianForOrg.mockResolvedValue(null);
    mockResolveMentorForOrg.mockResolvedValue(null);
    mockResolveStewardForOrg.mockResolvedValue(null);
  });

  it('falls back to preferred capability resolution', async () => {
    mockFindEmployeesByCapabilityTag.mockResolvedValue([{ id: 'ethics-1' }]);

    const result = await resolveOrchestrationTaskAssigneeUseCase({
      organizationId: 'org-1',
      task: buildTask({ ownerPolicyJson: { preferredCapability: 'risk-analysis' } }),
    });

    expect(result).toMatchObject({
      assigneeId: 'ethics-1',
      strategy: 'assignment_policy_capability',
      assignmentRole: 'executor',
    });
  });

  it('supports capability-first policy list', async () => {
    mockResolveGuardianForOrg.mockResolvedValue({ id: 'guardian-1' });

    const result = await resolveOrchestrationTaskAssigneeUseCase({
      organizationId: 'org-1',
      task: buildTask({
        ownerPolicyJson: { preferredCapabilities: ['ethics', 'coordination'] },
      }),
    });

    expect(result).toMatchObject({
      assigneeId: 'guardian-1',
      strategy: 'assignment_policy_capability_score',
      assignmentRole: 'executor',
    });
  });

  it('prefers highest-scored cached assignment candidate', async () => {
    const result = await resolveOrchestrationTaskAssigneeUseCase({
      organizationId: 'org-1',
      task: buildTask({
        assignments: [
          {
            id: 'assign-1',
            taskId: 'task-1',
            assigneeType: 'ai_employee',
            assigneeId: 'writer-1',
            selectionReason: 'low score',
            capabilityScore: 0.4,
            costScore: 0.9,
            reliabilityScore: 0.5,
            fallbackPolicyJson: {},
            createdAt: '2026-03-24T00:00:00.000Z',
          },
          {
            id: 'assign-2',
            taskId: 'task-1',
            assigneeType: 'ai_employee',
            assigneeId: 'publisher-1',
            selectionReason: 'high score',
            capabilityScore: 0.92,
            costScore: 0.3,
            reliabilityScore: 0.86,
            fallbackPolicyJson: {},
            createdAt: '2026-03-24T00:01:00.000Z',
          },
        ],
      }),
    });

    expect(result).toMatchObject({
      assigneeId: 'publisher-1',
      strategy: 'task_assignment_score',
      selectionReason: 'high score',
      assignmentRole: 'executor',
    });
  });

  it('falls back to the latest cached assignment', async () => {
    const result = await resolveOrchestrationTaskAssigneeUseCase({
      organizationId: 'org-1',
      task: buildTask({
        assignments: [
          {
            id: 'assign-1',
            taskId: 'task-1',
            assigneeType: 'ai_employee',
            assigneeId: 'writer-1',
            selectionReason: 'first',
            capabilityScore: 0,
            costScore: 0,
            reliabilityScore: 0,
            fallbackPolicyJson: {},
            createdAt: '2026-03-24T00:00:00.000Z',
          },
          {
            id: 'assign-2',
            taskId: 'task-1',
            assigneeType: 'ai_employee',
            assigneeId: 'publisher-1',
            selectionReason: 'latest',
            capabilityScore: 0,
            costScore: 0,
            reliabilityScore: 0,
            fallbackPolicyJson: {},
            createdAt: '2026-03-24T00:01:00.000Z',
          },
        ],
      }),
    });

    expect(result).toMatchObject({
      assigneeId: 'publisher-1',
      strategy: 'task_assignment_cache',
      selectionReason: 'latest',
      assignmentRole: 'executor',
    });
  });

  it('falls back to organization coordinator when no other route succeeds', async () => {
    mockResolveCoordinatorForOrg.mockResolvedValue({ id: 'coord-1' });

    const result = await resolveOrchestrationTaskAssigneeUseCase({
      organizationId: 'org-1',
      task: buildTask(),
    });

    expect(result).toMatchObject({
      assigneeId: 'coord-1',
      strategy: 'org_coordinator',
      assignmentRole: 'owner',
    });
  });
});
