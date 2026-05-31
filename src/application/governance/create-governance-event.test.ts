import { describe, expect, it, vi } from 'vitest';
import { createGovernanceEventUseCase } from './create-governance-event';

describe('createGovernanceEventUseCase', () => {
  it('defaults to human attention when flag is omitted', async () => {
    const repository = {
      createEvent: vi.fn().mockResolvedValue({ id: 'event-1' }),
    };

    await createGovernanceEventUseCase({
      organizationId: 'org-1',
      sourceType: 'orchestration_graph',
      severity: 'high',
      eventType: 'test.event',
      title: 'title',
      reason: 'reason',
      repository: repository as never,
    });

    expect(repository.createEvent).toHaveBeenCalledWith(
      expect.objectContaining({ requiresHumanAttention: true }),
    );
  });

  it('respects internal-review path when requiresHumanAttention=false', async () => {
    const repository = {
      createEvent: vi.fn().mockResolvedValue({ id: 'event-2' }),
    };

    await createGovernanceEventUseCase({
      organizationId: 'org-1',
      sourceType: 'orchestration_graph',
      severity: 'warning',
      eventType: 'test.event',
      title: 'title',
      reason: 'reason',
      requiresHumanAttention: false,
      repository: repository as never,
    });

    expect(repository.createEvent).toHaveBeenCalledWith(
      expect.objectContaining({ requiresHumanAttention: false }),
    );
  });
});
