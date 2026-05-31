import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { triggerAutoRecruitmentOnAssigneeFailureUseCase } from './trigger-auto-recruitment-on-assignee-failure';

const runRecruit = vi.fn();

vi.mock('./run-autonomous-market-recruitment', () => ({
  runAutonomousMarketRecruitmentUseCase: (...args: unknown[]) => runRecruit(...args),
}));

describe('triggerAutoRecruitmentOnAssigneeFailureUseCase', () => {
  beforeEach(() => {
    vi.stubEnv('NEXORA_AUTO_RECRUIT_COOLDOWN_MS', '3600000');
    runRecruit.mockReset();
    runRecruit.mockResolvedValue({
      selectedProfiles: [],
      offers: [],
      selectedProfile: null,
      offer: null,
      recruitmentRequest: { id: 'req-1' },
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('runs recruitment when workflow pipeline fails with no assignee', async () => {
    const mergeTaskOutputJson = vi.fn().mockResolvedValue(undefined);
    const orchestrationGraphRepository = {
      findTaskById: vi.fn().mockResolvedValue({
        id: 'task-1',
        outputJson: {},
        executorKind: 'content_pipeline_run',
      }),
      mergeTaskOutputJson,
    };

    await triggerAutoRecruitmentOnAssigneeFailureUseCase({
      organizationId: 'org-1',
      taskId: 'task-1',
      task: {
        id: 'task-1',
        executorKind: 'content_pipeline_run',
      } as never,
      errorMessage: 'Execution task has no autonomous assignee',
      orchestrationGraphRepository: orchestrationGraphRepository as never,
      marketRepository: {} as never,
    });

    expect(runRecruit).toHaveBeenCalledTimes(1);
    expect(mergeTaskOutputJson).toHaveBeenCalled();
  });

  it('does not run within cooldown when lastAttemptAt is recent', async () => {
    const mergeTaskOutputJson = vi.fn().mockResolvedValue(undefined);
    const recent = new Date(Date.now() - 60_000).toISOString();
    const orchestrationGraphRepository = {
      findTaskById: vi.fn().mockResolvedValue({
        id: 'task-1',
        outputJson: {
          autoRecruitment: {
            lastAttemptAt: recent,
          },
        },
        executorKind: 'content_pipeline_run',
      }),
      mergeTaskOutputJson,
    };

    await triggerAutoRecruitmentOnAssigneeFailureUseCase({
      organizationId: 'org-1',
      taskId: 'task-1',
      task: {
        id: 'task-1',
        executorKind: 'content_pipeline_run',
      } as never,
      errorMessage: 'Execution task has no autonomous assignee',
      orchestrationGraphRepository: orchestrationGraphRepository as never,
      marketRepository: {} as never,
    });

    expect(runRecruit).not.toHaveBeenCalled();
    expect(mergeTaskOutputJson).not.toHaveBeenCalled();
  });

  it('runs recruitment for research_pipeline when policy allows (default)', async () => {
    const mergeTaskOutputJson = vi.fn().mockResolvedValue(undefined);
    const orchestrationGraphRepository = {
      findTaskById: vi.fn().mockResolvedValue({
        id: 'task-1',
        outputJson: {},
        executorKind: 'research_pipeline',
      }),
      mergeTaskOutputJson,
    };

    await triggerAutoRecruitmentOnAssigneeFailureUseCase({
      organizationId: 'org-1',
      taskId: 'task-1',
      task: {
        id: 'task-1',
        executorKind: 'research_pipeline',
      } as never,
      errorMessage: 'Execution task has no autonomous assignee',
      orchestrationGraphRepository: orchestrationGraphRepository as never,
      marketRepository: {} as never,
    });

    expect(runRecruit).toHaveBeenCalledTimes(1);
    expect(mergeTaskOutputJson).toHaveBeenCalled();
  });

  it('skips when charter_review executor', async () => {
    await triggerAutoRecruitmentOnAssigneeFailureUseCase({
      organizationId: 'org-1',
      taskId: 'task-1',
      task: {
        id: 'task-1',
        executorKind: 'charter_review',
      } as never,
      errorMessage: 'Execution task has no autonomous assignee',
      orchestrationGraphRepository: {
        findTaskById: vi.fn(),
        mergeTaskOutputJson: vi.fn(),
      } as never,
    });

    expect(runRecruit).not.toHaveBeenCalled();
  });
});
