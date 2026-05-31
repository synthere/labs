import { describe, expect, it, afterEach, vi } from 'vitest';
import { getAutoRecruitCooldownMs } from './auto-recruit';

describe('getAutoRecruitCooldownMs', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('defaults to 24h when unset', () => {
    vi.stubEnv('NEXORA_AUTO_RECRUIT_COOLDOWN_MS', '');
    expect(getAutoRecruitCooldownMs()).toBe(86_400_000);
  });

  it('parses positive integer ms', () => {
    vi.stubEnv('NEXORA_AUTO_RECRUIT_COOLDOWN_MS', '5000');
    expect(getAutoRecruitCooldownMs()).toBe(5000);
  });

  it('falls back on invalid values', () => {
    vi.stubEnv('NEXORA_AUTO_RECRUIT_COOLDOWN_MS', 'not-a-number');
    expect(getAutoRecruitCooldownMs()).toBe(86_400_000);
  });
});
