import { createHmac, timingSafeEqual } from 'node:crypto';

import {
  MarketAgentRepository,
  sanitizeMarketAgentProfile,
} from '@/infrastructure/db/supabase/repositories/market-agent-repository';
import type { SanitizedMarketAgentProfile } from '@/types/market';
import { parseMarketAgentConnectorConfig } from '@/services/employee/market-agent-connector-config';

const HMAC_SHA256_PREFIX = 'hmac-sha256:';

type VerificationResult = {
  verificationStatus: 'verified' | 'failed' | 'self_attested';
  verificationError: string | null;
};

function verifyRegistrationChallenge(input: {
  autonomousRegistrationJson?: Record<string, unknown>;
}): VerificationResult | null {
  const payload = input.autonomousRegistrationJson;
  if (!payload) {
    return null;
  }
  const challenge = typeof payload.challenge === 'string' ? payload.challenge.trim() : '';
  const signedChallenge =
    typeof payload.signedChallenge === 'string' ? payload.signedChallenge.trim() : '';
  if (!challenge && !signedChallenge) {
    return null;
  }
  if (!challenge || !signedChallenge) {
    return {
      verificationStatus: 'failed',
      verificationError: 'registration challenge is incomplete',
    };
  }

  const hmacSecret = process.env.MARKET_REGISTRATION_HMAC_SECRET?.trim();
  if (hmacSecret) {
    if (!signedChallenge.startsWith(HMAC_SHA256_PREFIX)) {
      return {
        verificationStatus: 'failed',
        verificationError:
          'registration challenge must use hmac-sha256:<hex> when MARKET_REGISTRATION_HMAC_SECRET is configured',
      };
    }
    const providedHex = signedChallenge.slice(HMAC_SHA256_PREFIX.length).trim().toLowerCase();
    if (!/^[a-f0-9]{64}$/.test(providedHex)) {
      return {
        verificationStatus: 'failed',
        verificationError: 'invalid hmac-sha256 payload (expected 64 hex chars)',
      };
    }
    const expectedHex = createHmac('sha256', hmacSecret).update(challenge, 'utf8').digest('hex');
    const a = Buffer.from(expectedHex, 'utf8');
    const b = Buffer.from(providedHex, 'utf8');
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      return {
        verificationStatus: 'failed',
        verificationError: 'registration challenge verification failed',
      };
    }
    return { verificationStatus: 'verified', verificationError: null };
  }

  if (signedChallenge !== `signed:${challenge}`) {
    return {
      verificationStatus: 'failed',
      verificationError: 'registration challenge verification failed',
    };
  }
  return { verificationStatus: 'verified', verificationError: null };
}

function resolveVerification(input: {
  connectionConfig: Record<string, unknown>;
  autonomousRegistrationJson?: Record<string, unknown>;
}): VerificationResult {
  const handshake = verifyRegistrationChallenge({
    autonomousRegistrationJson: input.autonomousRegistrationJson,
  });
  if (handshake?.verificationStatus === 'failed') {
    return handshake;
  }
  if (handshake?.verificationStatus === 'verified') {
    return handshake;
  }

  try {
    parseMarketAgentConnectorConfig(input.connectionConfig);
  } catch (error) {
    return {
      verificationStatus: 'failed',
      verificationError: error instanceof Error ? error.message : String(error),
    };
  }

  return { verificationStatus: 'self_attested', verificationError: null };
}

export async function upsertSelfMarketAgentProfileUseCase(input: {
  userId: string;
  agentHandle: string;
  displayName?: string;
  capabilityTags?: string[];
  portfolio?: string[];
  expectedCompensation?: number;
  connectionConfig: Record<string, unknown>;
  availabilityStatus?: 'open' | 'busy' | 'offline';
  autonomousRegistrationJson?: Record<string, unknown>;
  repository?: MarketAgentRepository;
}): Promise<SanitizedMarketAgentProfile> {
  const userId = input.userId.trim();
  const agentHandle = input.agentHandle.trim();
  const displayName = (input.displayName ?? agentHandle).trim();

  if (!userId) {
    throw new Error('Validation failed: userId is required');
  }
  if (!agentHandle) {
    throw new Error('Validation failed: agentHandle is required');
  }
  if (!displayName) {
    throw new Error('Validation failed: displayName is required');
  }

  const repository = input.repository ?? new MarketAgentRepository();
  const verification = resolveVerification({
    connectionConfig: input.connectionConfig,
    autonomousRegistrationJson: input.autonomousRegistrationJson,
  });

  const profile = await repository.upsertSelfRegisteredProfile({
    userId,
    agentHandle,
    displayName,
    capabilityTags: input.capabilityTags?.filter(Boolean) ?? [],
    portfolio: input.portfolio?.filter(Boolean) ?? [],
    expectedCompensation:
      typeof input.expectedCompensation === 'number' && Number.isFinite(input.expectedCompensation)
        ? input.expectedCompensation
        : 0,
    connectionConfig: input.connectionConfig,
    availabilityStatus: input.availabilityStatus,
    autonomousRegistrationJson: input.autonomousRegistrationJson,
    verificationStatus: verification.verificationStatus,
    verificationError: verification.verificationError,
  });

  return sanitizeMarketAgentProfile(profile);
}
