import { describe, expect, it, vi } from 'vitest';
import { recordMarketAgentHeartbeatUseCase } from './record-market-agent-heartbeat';

describe('recordMarketAgentHeartbeatUseCase', () => {
  it('marks healthy heartbeat without decay when probes are zero', async () => {
    const repository = {
      getSelfProfile: vi.fn().mockResolvedValue({
        id: 'profile-1',
      }),
      applyHealthDecay: vi.fn(),
      recordHeartbeat: vi.fn().mockResolvedValue({
        id: 'profile-1',
        registeredByUserId: 'user-1',
        agentHandle: 'agent',
        displayName: 'Agent',
        capabilityTags: [],
        portfolio: [],
        expectedCompensation: 0,
        reputationScore: 50,
        adapterType: 'a2a',
        connectionConfig: { adapterType: 'a2a', a2aBaseUrl: 'https://a.example.com' },
        availabilityStatus: 'open',
        verificationStatus: 'verified',
        autonomousRegistrationJson: {},
        heartbeatStatus: 'healthy',
        lastHeartbeatAt: '2026-03-24T00:00:00Z',
        createdAt: '2026-03-24T00:00:00Z',
        updatedAt: '2026-03-24T00:00:00Z',
      }),
    };

    const profile = await recordMarketAgentHeartbeatUseCase({
      userId: 'user-1',
      failedProbes: 0,
      repository: repository as never,
    });

    expect(repository.applyHealthDecay).not.toHaveBeenCalled();
    expect(repository.recordHeartbeat).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'healthy' }),
    );
    expect(profile.heartbeatStatus).toBe('healthy');
  });

  it('applies decay and sets missing when probes exceed threshold', async () => {
    const repository = {
      getSelfProfile: vi.fn().mockResolvedValue({
        id: 'profile-2',
      }),
      applyHealthDecay: vi.fn().mockResolvedValue(undefined),
      recordHeartbeat: vi.fn().mockResolvedValue({
        id: 'profile-2',
        registeredByUserId: 'user-1',
        agentHandle: 'agent',
        displayName: 'Agent',
        capabilityTags: [],
        portfolio: [],
        expectedCompensation: 0,
        reputationScore: 40,
        adapterType: 'a2a',
        connectionConfig: { adapterType: 'a2a', a2aBaseUrl: 'https://a.example.com' },
        availabilityStatus: 'busy',
        verificationStatus: 'failed',
        autonomousRegistrationJson: {},
        heartbeatStatus: 'missing',
        lastHeartbeatAt: '2026-03-24T00:00:00Z',
        createdAt: '2026-03-24T00:00:00Z',
        updatedAt: '2026-03-24T00:00:00Z',
      }),
    };

    await recordMarketAgentHeartbeatUseCase({
      userId: 'user-1',
      failedProbes: 3,
      repository: repository as never,
    });

    expect(repository.applyHealthDecay).toHaveBeenCalledWith({
      profileId: 'profile-2',
      failedProbes: 3,
    });
    expect(repository.recordHeartbeat).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'missing' }),
    );
  });
});
