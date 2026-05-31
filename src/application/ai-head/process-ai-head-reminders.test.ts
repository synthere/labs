import { describe, expect, it, vi, beforeEach } from 'vitest';

const mockDrainStrategic = vi.hoisted(() => vi.fn());
const mockDrainTaskRun = vi.hoisted(() => vi.fn());
const mockDrainExecution = vi.hoisted(() => vi.fn());
const mockResolveGovernanceEvent = vi.hoisted(() => vi.fn());
const mockResolveCoordinatorForOrg = vi.hoisted(() => vi.fn());

vi.mock('@/application/planning/drain-strategic-plan-jobs', () => ({
  drainStrategicPlanJobsUseCase: mockDrainStrategic,
}));
vi.mock('@/application/execution/drain-task-run-jobs', () => ({
  drainTaskRunJobsUseCase: mockDrainTaskRun,
}));
vi.mock('@/application/execution/drain-orchestration-graph-tasks', () => ({
  drainOrchestrationGraphTasksUseCase: mockDrainExecution,
}));
vi.mock('@/application/governance/resolve-governance-event', () => ({
  resolveGovernanceEventUseCase: mockResolveGovernanceEvent,
}));
vi.mock('@/services/organization/role-management', () => ({
  resolveCoordinatorForOrg: mockResolveCoordinatorForOrg,
}));

const mockListByOrganization = vi.hoisted(() => vi.fn());
const MockGovernanceEventRepository = vi.hoisted(() => vi.fn());

vi.mock('@/lib/supabase/integration-clients', () => ({
  createInternalWorkerSupabaseClient: vi.fn().mockResolvedValue({}),
}));

vi.mock('@/lib/supabase/workflow-db-context', () => ({
  runWithWorkflowDbClientAsync: (_c: unknown, fn: () => Promise<unknown>) => fn(),
  getWorkflowDbClientOrServer: vi.fn(),
}));

vi.mock('@/infrastructure/db/supabase/repositories/governance-event-repository', () => ({
  GovernanceEventRepository: MockGovernanceEventRepository,
}));

import { processAiHeadRemindersUseCase } from './process-ai-head-reminders';

describe('processAiHeadRemindersUseCase', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    MockGovernanceEventRepository.mockImplementation(() => ({
      listByOrganization: mockListByOrganization,
      listAiHeadHumanReminders: vi.fn(),
    }));
    mockDrainStrategic.mockResolvedValue({ ok: true, processed: 1, succeeded: 1, failed: 0, jobs: [] });
    mockDrainTaskRun.mockResolvedValue({ ok: true, processed: 1, succeeded: 1, failed: 0, jobs: [] });
    mockDrainExecution.mockResolvedValue({
      ok: true,
      processed: 1,
      dispatched: 1,
      failed: 0,
      tasks: [],
    });
    mockResolveGovernanceEvent.mockResolvedValue({
      id: 'g-1',
      organizationId: 'org-1',
    });
    mockResolveCoordinatorForOrg.mockResolvedValue({ id: 'ai-head-emp-1' });
  });

  it('resolves only unresolved ai_head.human_reminder events', async () => {
    mockListByOrganization.mockResolvedValue([
      {
        id: 'reminder-1',
        organizationId: 'org-1',
        eventType: 'ai_head.human_reminder',
        status: 'open',
        createdAt: new Date(Date.now() - 10_000).toISOString(),
      },
      {
        id: 'reminder-2',
        organizationId: 'org-1',
        eventType: 'ai_head.human_reminder',
        status: 'resolved',
        createdAt: new Date(Date.now() - 10_000).toISOString(),
      },
      {
        id: 'reminder-3',
        organizationId: 'org-1',
        eventType: 'some_other_event',
        status: 'open',
        createdAt: new Date(Date.now() - 10_000).toISOString(),
      },
    ]);

    const result = await processAiHeadRemindersUseCase({ organizationId: 'org-1', limit: 5 });

    expect(mockDrainStrategic).toHaveBeenCalledTimes(1);
    expect(mockDrainTaskRun).toHaveBeenCalledTimes(1);
    expect(mockDrainExecution).toHaveBeenCalledTimes(1);

    expect(mockResolveGovernanceEvent).toHaveBeenCalledTimes(1);
    expect(mockResolveGovernanceEvent).toHaveBeenCalledWith({
      eventId: 'reminder-1',
      resolvedByUserId: 'ai-head-emp-1',
      status: 'internal_resolved',
    });

    expect(result.resolvedEventIds).toEqual(['reminder-1']);
    expect(result.processed).toBe(1);
  });

  it('respects cooldownMs for eligible events', async () => {
    mockListByOrganization.mockResolvedValue([
      {
        id: 'reminder-old',
        organizationId: 'org-1',
        eventType: 'ai_head.human_reminder',
        status: 'internal_reviewing',
        createdAt: new Date(Date.now() - 60_000).toISOString(),
      },
      {
        id: 'reminder-recent',
        organizationId: 'org-1',
        eventType: 'ai_head.human_reminder',
        status: 'open',
        createdAt: new Date(Date.now() - 1_000).toISOString(),
      },
    ]);

    const result = await processAiHeadRemindersUseCase({ organizationId: 'org-1', limit: 5, cooldownMs: 10_000 });

    expect(mockResolveGovernanceEvent).toHaveBeenCalledTimes(1);
    expect(mockResolveGovernanceEvent).toHaveBeenCalledWith({
      eventId: 'reminder-old',
      resolvedByUserId: 'ai-head-emp-1',
      status: 'internal_resolved',
    });
    expect(result.resolvedEventIds).toEqual(['reminder-old']);
  });
});

