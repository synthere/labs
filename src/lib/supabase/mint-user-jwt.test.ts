import { describe, expect, it, beforeEach } from 'vitest';
import { decodeProtectedHeader, exportJWK, generateKeyPair, jwtVerify } from 'jose';
import { mintSupabaseAuthenticatedJwt } from './mint-user-jwt';

describe('mintSupabaseAuthenticatedJwt', () => {
  beforeEach(() => {
    delete process.env.SUPABASE_JWT_SIGNING_PRIVATE_JWK;
    delete process.env.SUPABASE_JWT_SIGNING_KEY_ID;
    delete process.env.SUPABASE_JWT_SECRET;
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  });

  it('mints ES256 with SUPABASE_JWT_SIGNING_PRIVATE_JWK and verifies with public key', async () => {
    const { privateKey, publicKey } = await generateKeyPair('ES256', { extractable: true });
    const privateJwk = (await exportJWK(privateKey)) as Record<string, string>;
    privateJwk.kid = 'test-kid-es256';

    process.env.SUPABASE_JWT_SIGNING_PRIVATE_JWK = JSON.stringify(privateJwk);

    const token = await mintSupabaseAuthenticatedJwt('00000000-0000-4000-8000-000000000001');
    const verified = await jwtVerify(token, publicKey);

    expect(verified.protectedHeader.alg).toBe('ES256');
    expect(verified.protectedHeader.kid).toBe('test-kid-es256');
    expect(verified.payload.sub).toBe('00000000-0000-4000-8000-000000000001');
    expect(verified.payload.role).toBe('authenticated');
  });

  it('uses SUPABASE_JWT_SIGNING_KEY_ID when kid omitted from JWK', async () => {
    const { privateKey, publicKey } = await generateKeyPair('ES256', { extractable: true });
    const privateJwk = (await exportJWK(privateKey)) as Record<string, string>;
    delete privateJwk.kid;

    process.env.SUPABASE_JWT_SIGNING_PRIVATE_JWK = JSON.stringify(privateJwk);
    process.env.SUPABASE_JWT_SIGNING_KEY_ID = 'kid-from-env';

    const token = await mintSupabaseAuthenticatedJwt('user-2');
    const verified = await jwtVerify(token, publicKey);

    expect(verified.protectedHeader.kid).toBe('kid-from-env');
  });

  it('mints HS256 with SUPABASE_JWT_SECRET when JWK unset', async () => {
    process.env.SUPABASE_JWT_SECRET = 'test-secret-at-least-32-chars-long-xx';

    const token = await mintSupabaseAuthenticatedJwt('user-hs256');

    expect(decodeProtectedHeader(token).alg).toBe('HS256');
  });

  it('prefers signing JWK over HS256 secret when both set', async () => {
    const { privateKey, publicKey } = await generateKeyPair('ES256', { extractable: true });
    const privateJwk = (await exportJWK(privateKey)) as Record<string, string>;
    privateJwk.kid = 'prefer-jwk';

    process.env.SUPABASE_JWT_SIGNING_PRIVATE_JWK = JSON.stringify(privateJwk);
    process.env.SUPABASE_JWT_SECRET = 'test-secret-at-least-32-chars-long-xx';

    const token = await mintSupabaseAuthenticatedJwt('user-3');

    expect(decodeProtectedHeader(token).alg).toBe('ES256');
    await expect(jwtVerify(token, publicKey)).resolves.toBeDefined();
  });

  it('mints RS256 when JWK is RSA', async () => {
    const { privateKey, publicKey } = await generateKeyPair('RS256', { extractable: true });
    const privateJwk = (await exportJWK(privateKey)) as Record<string, string>;
    privateJwk.kid = 'rsa-kid';

    process.env.SUPABASE_JWT_SIGNING_PRIVATE_JWK = JSON.stringify(privateJwk);

    const token = await mintSupabaseAuthenticatedJwt('user-rsa');
    const verified = await jwtVerify(token, publicKey);

    expect(verified.protectedHeader.alg).toBe('RS256');
    expect(verified.protectedHeader.kid).toBe('rsa-kid');
  });

  it('throws when neither JWK nor secret', async () => {
    await expect(mintSupabaseAuthenticatedJwt('x')).rejects.toThrow(
      /SUPABASE_JWT_SIGNING_PRIVATE_JWK|SUPABASE_JWT_SECRET/,
    );
  });

  it('throws for unsupported EC curve', async () => {
    const { privateKey } = await generateKeyPair('ES256', { extractable: true });
    const privateJwk = (await exportJWK(privateKey)) as Record<string, string>;
    privateJwk.kid = 'bad-crv';
    privateJwk.crv = 'P-384';

    process.env.SUPABASE_JWT_SIGNING_PRIVATE_JWK = JSON.stringify(privateJwk);

    await expect(mintSupabaseAuthenticatedJwt('u')).rejects.toThrow(/unsupported EC curve/);
  });
});
