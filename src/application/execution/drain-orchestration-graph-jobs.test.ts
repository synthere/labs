import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockClaimNextQueuedJob = vi.hoisted(() => vi.fn());
const mockMarkSucceeded = vi.hoisted(() => vi.fn());
const mockMarkFailed = vi.hoisted(() => vi.fn());
const mockGetLatestApprovedStrategicPlan = vi.hoisted(() => vi.fn());

vi.mock('@/lib/supabase/integration-clients', () => ({
  createInternalWorkerSupabaseClient: vi.fn().mockResolvedValue({}),
}));

vi.mock('@/lib/supabase/workflow-db-context', () => ({
  runWithWorkflowDbClientAsync: (_c: unknown, fn: () => Promise<unknown>) => fn(),
}));

vi.mock('@/infrastructure/db/supabase/repositories/orchestration-graph-job-repository', () => ({
  OrchestrationGraphJobRepository: vi.fn().mockImplementation(() => ({
    claimNextQueuedJob: mockClaimNextQueuedJob,
    markSucceeded: mockMarkSucceeded,
    markFailed: mockMarkFailed,
  })),
}));

vi.mock('@/infrastructure/db/supabase/repositories/organization-charter-repository', () => ({
  OrganizationCharterRepository: vi.fn().mockImplementation(() => ({
    getLatestApprovedStrategicPlan: mockGetLatestApprovedStrategicPlan,
  })),
}));

const mockGenerateOrchestrationGraphUseCase = vi.hoisted(() => vi.fn());
vi.mock('@/application/execution/generate-orchestration-graph', () => ({
  generateOrchestrationGraphUseCase: mockGenerateOrchestrationGraphUseCase,
}));

const mockGenerateExecutionPlanUseCase = vi.hoisted(() => vi.fn());
vi.mock('@/application/planning/generate-execution-plan', () => ({
  generateExecutionPlanUseCase: mockGenerateExecutionPlanUseCase,
}));

const mockUpsertPlanWithRevision = vi.hoisted(() => vi.fn());
const mockAttachCompiledGraph = vi.hoisted(() => vi.fn());
vi.mock('@/infrastructure/db/supabase/repositories/execution-plan-repository', () => ({
  ExecutionPlanRepository: vi.fn().mockImplementation(() => ({
    upsertPlanWithRevision: mockUpsertPlanWithRevision,
    attachCompiledGraph: mockAttachCompiledGraph,
  })),
}));

import { drainOrchestrationGraphJobsUseCase } from './drain-orchestration-graph-jobs';

describe('drainOrchestrationGraphJobsUseCase', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockClaimNextQueuedJob.mockResolvedValue(null);
    mockGetLatestApprovedStrategicPlan.mockResolvedValue({
      id: 'plan-1',
      organizationId: 'org-1',
      charterVersionId: 'cv-1',
      initiatives: [],
    });
    mockGenerateExecutionPlanUseCase.mockResolvedValue({
      finalDecision: { compiledTasks: [] },
    });
    mockUpsertPlanWithRevision.mockResolvedValue({
      plan: { id: 'ep-1' },
      revision: { id: 'rev-1' },
    });
    mockAttachCompiledGraph.mockResolvedValue(undefined);
    mockGenerateOrchestrationGraphUseCase.mockResolvedValue({
      graph: { id: 'graph-1' },
    });
  });

  it('returns zero processed when no queued jobs', async () => {
    const result = await drainOrchestrationGraphJobsUseCase(5);
    expect(result.processed).toBe(0);
    expect(mockGenerateOrchestrationGraphUseCase).not.toHaveBeenCalled();
  });

  it('generates graph and marks job succeeded', async () => {
    mockClaimNextQueuedJob
      .mockResolvedValueOnce({
        id: 'job-1',
        organizationId: 'org-1',
        requestedByUserId: 'user-1',
        status: 'running',
        attemptCount: 1,
        maxAttempts: 5,
        queuedAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      })
      .mockResolvedValueOnce(null);

    const result = await drainOrchestrationGraphJobsUseCase(5);

    expect(result.succeeded).toBe(1);
    expect(mockGenerateExecutionPlanUseCase).toHaveBeenCalledWith(
      expect.objectContaining({ organizationId: 'org-1' }),
    );
    expect(mockUpsertPlanWithRevision).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: 'org-1',
        strategicPlanId: 'plan-1',
      }),
    );
    expect(mockGenerateOrchestrationGraphUseCase).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: 'org-1',
        sourceExecutionPlanRevisionId: 'rev-1',
      }),
    );
    expect(mockAttachCompiledGraph).toHaveBeenCalledWith('rev-1', 'graph-1');
    expect(mockMarkSucceeded).toHaveBeenCalledWith('job-1', 'graph-1');
  });
});
