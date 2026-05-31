import { describe, expect, it } from 'vitest';

import { hashLocalAuthPassword, verifyLocalAuthPassword } from '@/lib/auth/local-mode/password';

describe('local auth password', () => {
  it('hashes and verifies passwords', () => {
    const hash = hashLocalAuthPassword('secret-pass');
    expect(hash.startsWith('scrypt$')).toBe(true);
    expect(verifyLocalAuthPassword('secret-pass', hash)).toBe(true);
    expect(verifyLocalAuthPassword('wrong', hash)).toBe(false);
  });
});
