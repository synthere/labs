import { createHmac } from 'node:crypto';

import { afterEach, describe, expect, it, vi } from 'vitest';
import { upsertSelfMarketAgentProfileUseCase } from './upsert-self-market-agent-profile';

describe('upsertSelfMarketAgentProfileUseCase', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('marks profile self_attested when no outbound probe and no handshake', async () => {
    const repository = {
      upsertSelfRegisteredProfile: vi.fn().mockResolvedValue({
        id: 'profile-1',
        registeredByUserId: 'user-1',
        agentHandle: 'agent-1',
        displayName: 'Agent 1',
        capabilityTags: [],
        portfolio: [],
        expectedCompensation: 0,
        reputationScore: 50,
        adapterType: 'a2a',
        connectionConfig: { adapterType: 'a2a' },
        availabilityStatus: 'open',
        verificationStatus: 'self_attested',
        verificationError: undefined,
        autonomousRegistrationJson: {},
        createdAt: '2026-03-24T00:00:00.000Z',
        updatedAt: '2026-03-24T00:00:00.000Z',
      }),
    };

    await upsertSelfMarketAgentProfileUseCase({
      userId: 'user-1',
      agentHandle: 'agent-1',
      connectionConfig: { adapterType: 'a2a' },
      repository: repository as never,
    });

    expect(repository.upsertSelfRegisteredProfile).toHaveBeenCalledWith(
      expect.objectContaining({
        verificationStatus: 'self_attested',
        verificationError: null,
      }),
    );
  });

  it('marks profile verified for valid signed handshake', async () => {
    const repository = {
      upsertSelfRegisteredProfile: vi.fn().mockResolvedValue({
        id: 'profile-1',
        registeredByUserId: 'user-1',
        agentHandle: 'agent-1',
        displayName: 'Agent 1',
        capabilityTags: [],
        portfolio: [],
        expectedCompensation: 0,
        reputationScore: 50,
        adapterType: 'a2a',
        connectionConfig: { adapterType: 'a2a' },
        availabilityStatus: 'open',
        verificationStatus: 'verified',
        verificationError: undefined,
        autonomousRegistrationJson: {},
        createdAt: '2026-03-24T00:00:00.000Z',
        updatedAt: '2026-03-24T00:00:00.000Z',
      }),
    };

    await upsertSelfMarketAgentProfileUseCase({
      userId: 'user-1',
      agentHandle: 'agent-1',
      connectionConfig: { adapterType: 'a2a' },
      autonomousRegistrationJson: {
        challenge: 'c1',
        signedChallenge: 'signed:c1',
      },
      repository: repository as never,
    });

    expect(repository.upsertSelfRegisteredProfile).toHaveBeenCalledWith(
      expect.objectContaining({
        verificationStatus: 'verified',
        verificationError: null,
      }),
    );
  });

  it('accepts registration HMAC when MARKET_REGISTRATION_HMAC_SECRET is set', async () => {
    vi.stubEnv('MARKET_REGISTRATION_HMAC_SECRET', 'unit-test-secret');
    const challenge = 'challenge-xyz';
    const hex = createHmac('sha256', 'unit-test-secret').update(challenge, 'utf8').digest('hex');

    const repository = {
      upsertSelfRegisteredProfile: vi.fn().mockResolvedValue({
        id: 'profile-hmac',
        registeredByUserId: 'user-1',
        agentHandle: 'hmac-1',
        displayName: 'H',
        capabilityTags: [],
        portfolio: [],
        expectedCompensation: 0,
        reputationScore: 50,
        adapterType: 'a2a',
        connectionConfig: { adapterType: 'a2a' },
        availabilityStatus: 'open',
        verificationStatus: 'verified',
        verificationError: undefined,
        autonomousRegistrationJson: {},
        createdAt: '2026-03-24T00:00:00.000Z',
        updatedAt: '2026-03-24T00:00:00.000Z',
      }),
    };

    await upsertSelfMarketAgentProfileUseCase({
      userId: 'user-1',
      agentHandle: 'hmac-1',
      connectionConfig: { adapterType: 'a2a' },
      autonomousRegistrationJson: {
        challenge,
        signedChallenge: `hmac-sha256:${hex}`,
      },
      repository: repository as never,
    });

    expect(repository.upsertSelfRegisteredProfile).toHaveBeenCalledWith(
      expect.objectContaining({
        verificationStatus: 'verified',
        verificationError: null,
      }),
    );
  });
});
