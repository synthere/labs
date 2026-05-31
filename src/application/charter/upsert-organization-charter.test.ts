import { describe, expect, it, vi } from 'vitest';
import type { OrganizationCharterSnapshot } from '@/types/organization-charter';
import { upsertOrganizationCharterUseCase } from './upsert-organization-charter';

describe('upsertOrganizationCharterUseCase', () => {
  it('marks latest orchestration graph for revalidation after charter update', async () => {
    const charterSnapshot: OrganizationCharterSnapshot = {
      charter: {
        id: 'charter-1',
        organizationId: 'org-1',
        currentVersionId: 'version-2',
        status: 'active',
        createdBy: 'user-1',
        createdAt: '2026-03-24T10:00:00.000Z',
        updatedAt: '2026-03-24T10:00:00.000Z',
      },
      currentVersion: {
        id: 'version-2',
        charterId: 'charter-1',
        versionNumber: 2,
        vision: 'vision',
        mission: 'mission',
        domain: 'domain',
        constraintsJson: {},
        budgetPolicyJson: {},
        successMetricsJson: {},
        governancePolicyJson: {},
        createdBy: 'user-1',
        effectiveFrom: '2026-03-24T10:00:00.000Z',
        createdAt: '2026-03-24T10:00:00.000Z',
      },
    };
    const repository = {
      upsertCurrentCharter: vi.fn().mockResolvedValue(charterSnapshot),
    };
    const orchestrationGraphRepository = {
      markLatestGraphNeedsRevalidation: vi.fn().mockResolvedValue(undefined),
    };

    const result = await upsertOrganizationCharterUseCase({
      organizationId: ' org-1 ',
      actorUserId: ' user-1 ',
      vision: ' vision ',
      mission: ' mission ',
      domain: ' domain ',
      repository: repository as never,
      orchestrationGraphRepository,
    });

    expect(result).toBe(charterSnapshot);
    expect(repository.upsertCurrentCharter).toHaveBeenCalledWith({
      organizationId: 'org-1',
      actorUserId: 'user-1',
      vision: 'vision',
      mission: 'mission',
      domain: 'domain',
      constraintsJson: {},
      budgetPolicyJson: {},
      successMetricsJson: {},
      governancePolicyJson: {},
    });
    expect(orchestrationGraphRepository.markLatestGraphNeedsRevalidation).toHaveBeenCalledWith({
      organizationId: 'org-1',
      reason: 'charter_updated',
      triggeredByUserId: 'user-1',
    });
  });
});
