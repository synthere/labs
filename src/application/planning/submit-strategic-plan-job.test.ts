import { describe, expect, it, vi } from 'vitest';
import { submitStrategicPlanJobUseCase } from './submit-strategic-plan-job';

describe('submitStrategicPlanJobUseCase', () => {
  it('queues a strategic plan job', async () => {
    const repository = {
      createQueuedJob: vi.fn().mockResolvedValue({
        id: 'job-1',
        organizationId: 'org-1',
        requestedByUserId: 'user-1',
        planningHorizon: '30d',
        status: 'queued',
      }),
    };

    const result = await submitStrategicPlanJobUseCase({
      organizationId: ' org-1 ',
      requestedByUserId: ' user-1 ',
      planningHorizon: '30d',
      repository: repository as never,
    });

    expect(result.status).toBe(202);
    expect(repository.createQueuedJob).toHaveBeenCalledWith({
      organizationId: 'org-1',
      requestedByUserId: 'user-1',
      planningHorizon: '30d',
      outputLocale: 'en',
      generatedByEmployeeId: null,
    });
    expect(result.body.ok).toBe(true);
  });

  it('forwards outputLocale zh to the repository', async () => {
    const repository = {
      createQueuedJob: vi.fn().mockResolvedValue({ id: 'job-2' }),
    };

    await submitStrategicPlanJobUseCase({
      organizationId: 'org-1',
      requestedByUserId: 'user-1',
      outputLocale: 'zh',
      repository: repository as never,
    });

    expect(repository.createQueuedJob).toHaveBeenCalledWith(
      expect.objectContaining({ outputLocale: 'zh' }),
    );
  });
});
