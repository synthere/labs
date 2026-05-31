import { describe, expect, it, vi } from 'vitest';
import { runAutonomousMarketRecruitmentUseCase } from './run-autonomous-market-recruitment';

describe('runAutonomousMarketRecruitmentUseCase', () => {
  it('creates multiple offers when maxOffers is provided', async () => {
    const repository = {
      listActiveMarketProfiles: vi.fn().mockResolvedValue([
        {
          id: 'profile-1',
          expectedCompensation: 100,
          reputationScore: 90,
          capabilityTags: ['planning'],
          connectionConfig: {},
        },
        {
          id: 'profile-2',
          expectedCompensation: 110,
          reputationScore: 88,
          capabilityTags: ['analysis'],
          connectionConfig: {},
        },
      ]),
      createRecruitmentOffer: vi
        .fn()
        .mockResolvedValueOnce({ id: 'offer-1' })
        .mockResolvedValueOnce({ id: 'offer-2' }),
    };

    const result = await runAutonomousMarketRecruitmentUseCase({
      organizationId: 'org-1',
      roleId: 'role-1',
      maxOffers: 2,
      repository: repository as never,
    });

    expect(repository.createRecruitmentOffer).toHaveBeenCalledTimes(2);
    expect(result.offers).toHaveLength(2);
    expect(result.offer).toEqual({ id: 'offer-1' });
    expect(result.selectedProfiles).toHaveLength(2);
    expect(result.selectedProfile?.id).toBe('profile-1');
    expect(result.recruitmentRequest).toBeNull();
  });

  it('creates recruitment request when no market profiles match', async () => {
    const repository = {
      listActiveMarketProfiles: vi.fn().mockResolvedValue([]),
      findOpenRecruitmentRequestByTaskId: vi.fn().mockResolvedValue(null),
      createRecruitmentRequest: vi.fn().mockResolvedValue({
        id: 'req-1',
        organizationId: 'org-1',
        roleId: 'role-1',
        staffingReason: 'Autonomous staffing request generated from organization execution needs.',
        capabilityRequirements: ['planning'],
        requestStatus: 'open',
        payloadJson: {},
        createdAt: '2020-01-01T00:00:00.000Z',
        updatedAt: '2020-01-01T00:00:00.000Z',
      }),
    };

    const result = await runAutonomousMarketRecruitmentUseCase({
      organizationId: 'org-1',
      roleId: 'role-1',
      requiredCapabilityTags: ['planning'],
      initiatedByTaskId: 'task-1',
      repository: repository as never,
    });

    expect(repository.createRecruitmentRequest).toHaveBeenCalled();
    expect(result.recruitmentRequest?.id).toBe('req-1');
    expect(result.offers).toHaveLength(0);
  });

  it('infers role and capabilities from execution task owner policy', async () => {
    const repository = {
      listActiveMarketProfiles: vi.fn().mockResolvedValue([
        {
          id: 'profile-1',
          expectedCompensation: 100,
          reputationScore: 90,
          capabilityTags: ['ethics'],
          connectionConfig: {},
        },
      ]),
      createRecruitmentOffer: vi.fn().mockResolvedValue({ id: 'offer-1' }),
    };
    const orchestrationGraphRepository = {
      findTaskById: vi.fn().mockResolvedValue({
        id: 'task-1',
        title: 'Governance watch',
        ownerPolicyJson: {
          preferredRoleSlug: 'guardian',
          preferredCapability: 'ethics',
        },
      }),
    };

    const result = await runAutonomousMarketRecruitmentUseCase({
      organizationId: 'org-1',
      initiatedByTaskId: 'task-1',
      repository: repository as never,
      orchestrationGraphRepository,
    });

    expect(repository.listActiveMarketProfiles).toHaveBeenCalledWith(
      expect.objectContaining({
        requiredCapabilityTags: ['ethics'],
      }),
    );
    expect(repository.createRecruitmentOffer).toHaveBeenCalledWith(
      expect.objectContaining({
        staffingReason: expect.stringContaining('Governance watch'),
      }),
    );
    expect(result.offer?.id).toBe('offer-1');
    expect(result.recruitmentRequest).toBeNull();
  });

  it('supports staffing plan with multiple recruitment items', async () => {
    const repository = {
      listActiveMarketProfiles: vi
        .fn()
        .mockResolvedValueOnce([
          {
            id: 'profile-plan-1',
            expectedCompensation: 120,
            reputationScore: 91,
            capabilityTags: ['planning'],
            connectionConfig: {},
          },
        ])
        .mockResolvedValueOnce([
          {
            id: 'profile-plan-2',
            expectedCompensation: 130,
            reputationScore: 89,
            capabilityTags: ['analysis'],
            connectionConfig: {},
          },
        ]),
      createRecruitmentOffer: vi
        .fn()
        .mockResolvedValueOnce({ id: 'offer-plan-1' })
        .mockResolvedValueOnce({ id: 'offer-plan-2' }),
    };

    const result = await runAutonomousMarketRecruitmentUseCase({
      organizationId: 'org-1',
      staffingPlan: [
        { roleId: 'role-a', requiredCapabilityTags: ['planning'], maxOffers: 1, priority: 'high' },
        { roleId: 'role-b', requiredCapabilityTags: ['analysis'], maxOffers: 1, priority: 'medium' },
      ],
      repository: repository as never,
    });

    expect(repository.createRecruitmentOffer).toHaveBeenCalledTimes(2);
    expect(result.staffingPlanResults).toHaveLength(2);
    expect(result.staffingPlanResults?.[0]).toMatchObject({
      index: 0,
      priority: 'high',
    });
    expect(result.staffingPlanResults?.[1]).toMatchObject({
      index: 1,
      priority: 'medium',
    });
  });
});
