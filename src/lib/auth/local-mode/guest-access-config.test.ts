import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  hasLocalAuthSessionCookie,
  isLocalGuestAccessEnabled,
  safeGuestRedirectPath,
} from '@/lib/auth/local-mode/guest-access-config';

describe('guest-access-config', () => {
  const env = process.env;

  beforeEach(() => {
    process.env = { ...env };
  });

  afterEach(() => {
    process.env = env;
  });

  it('is disabled when DATA_PROVIDER is not local', () => {
    process.env.DATA_PROVIDER = 'supabase';
    process.env.NODE_ENV = 'development';
    expect(isLocalGuestAccessEnabled()).toBe(false);
  });

  it('is enabled in development when local and flag unset', () => {
    process.env.DATA_PROVIDER = 'local';
    process.env.NODE_ENV = 'development';
    delete process.env.LOCAL_GUEST_ACCESS;
    expect(isLocalGuestAccessEnabled()).toBe(true);
  });

  it('is disabled in production unless LOCAL_GUEST_ACCESS=true', () => {
    process.env.DATA_PROVIDER = 'local';
    process.env.NODE_ENV = 'production';
    delete process.env.LOCAL_GUEST_ACCESS;
    expect(isLocalGuestAccessEnabled()).toBe(false);

    process.env.LOCAL_GUEST_ACCESS = 'true';
    expect(isLocalGuestAccessEnabled()).toBe(true);
  });

  it('safeGuestRedirectPath rejects open redirects', () => {
    expect(safeGuestRedirectPath('/dashboard')).toBe('/dashboard');
    expect(safeGuestRedirectPath('https://evil.test')).toBe('/dashboard');
    expect(safeGuestRedirectPath('//evil.test')).toBe('/dashboard');
  });

  it('hasLocalAuthSessionCookie detects syntherelabs_local_session', () => {
    expect(hasLocalAuthSessionCookie(undefined)).toBe(false);
    expect(hasLocalAuthSessionCookie('other=1')).toBe(false);
    expect(hasLocalAuthSessionCookie('syntherelabs_local_session=abc')).toBe(true);
  });
});
