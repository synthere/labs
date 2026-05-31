/**
 * @file mint-user-jwt.ts
 * @brief Mint short-lived Supabase-compatible JWTs (`role: authenticated`, `sub` = user id).
 *
 * Two server-only configuration modes (pick one):
 *
 * 1. **JWT Signing Keys (recommended)** — `SUPABASE_JWT_SIGNING_PRIVATE_JWK`: JSON string of a
 *    private JWK (e.g. EC P-256 from `supabase gen signing-key --algorithm ES256` after import).
 *    Header must include `kid` matching the active key in Dashboard (from JWK or
 *    `SUPABASE_JWT_SIGNING_KEY_ID`). Algorithms: ES256 (P-256), RS256 (RSA).
 *
 * 2. **Legacy** — `SUPABASE_JWT_SECRET`: symmetric HS256 (Project Settings → API legacy JWT secret).
 */

import { importJWK, SignJWT } from 'jose';

type JwkRecord = Record<string, unknown>;

function inferSigningAlg(jwk: JwkRecord): 'ES256' | 'RS256' {
  const kty = jwk.kty;
  if (kty === 'RSA') {
    return 'RS256';
  }
  if (kty === 'EC') {
    const crv = jwk.crv;
    if (crv === 'P-256') {
      return 'ES256';
    }
    throw new Error(
      `mintSupabaseAuthenticatedJwt: unsupported EC curve ${String(crv)}; use P-256 (ES256) for Supabase signing keys`,
    );
  }
  if (kty === 'OKP') {
    throw new Error(
      'mintSupabaseAuthenticatedJwt: OKP / EdDSA signing keys are not supported in this mint helper',
    );
  }
  throw new Error(`mintSupabaseAuthenticatedJwt: unsupported JWK kty ${String(kty)}`);
}

function resolveKid(jwk: JwkRecord): string {
  const fromJwk = typeof jwk.kid === 'string' ? jwk.kid.trim() : '';
  if (fromJwk !== '') {
    return fromJwk;
  }
  const fromEnv = process.env.SUPABASE_JWT_SIGNING_KEY_ID?.trim() ?? '';
  if (fromEnv !== '') {
    return fromEnv;
  }
  throw new Error(
    'mintSupabaseAuthenticatedJwt: signing key JWK must include "kid" or set SUPABASE_JWT_SIGNING_KEY_ID (match Dashboard JWT signing key)',
  );
}

function parsePrivateJwkFromEnv(): JwkRecord {
  const raw = process.env.SUPABASE_JWT_SIGNING_PRIVATE_JWK?.trim();
  if (!raw) {
    throw new Error('SUPABASE_JWT_SIGNING_PRIVATE_JWK is empty');
  }
  try {
    return JSON.parse(raw) as JwkRecord;
  } catch {
    throw new Error(
      'mintSupabaseAuthenticatedJwt: SUPABASE_JWT_SIGNING_PRIVATE_JWK must be valid JSON (private JWK)',
    );
  }
}

async function mintWithSigningKeyJwk(userId: string, expiresInSec: number): Promise<string> {
  const jwk = parsePrivateJwkFromEnv();
  const alg = inferSigningAlg(jwk);
  const kid = resolveKid(jwk);
  const key = await importJWK(jwk, alg);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? '';

  const builder = new SignJWT({ role: 'authenticated' })
    .setProtectedHeader({ alg, typ: 'JWT', kid })
    .setSubject(userId.trim())
    .setIssuedAt()
    .setExpirationTime(`${Math.max(60, Math.min(expiresInSec, 24 * 3600))}s`)
    .setAudience('authenticated');

  if (url) {
    builder.setIssuer(url);
  }

  return builder.sign(key);
}

async function mintWithHs256Secret(userId: string, expiresInSec: number): Promise<string> {
  const secret = process.env.SUPABASE_JWT_SECRET?.trim();
  if (!secret) {
    throw new Error(
      'mintSupabaseAuthenticatedJwt: set SUPABASE_JWT_SIGNING_PRIVATE_JWK (JWT Signing Keys) or SUPABASE_JWT_SECRET (legacy HS256)',
    );
  }

  const key = new TextEncoder().encode(secret);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? '';

  const builder = new SignJWT({ role: 'authenticated' })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject(userId.trim())
    .setIssuedAt()
    .setExpirationTime(`${Math.max(60, Math.min(expiresInSec, 24 * 3600))}s`)
    .setAudience('authenticated');

  if (url) {
    builder.setIssuer(url);
  }

  return builder.sign(key);
}

/**
 * Creates a JWT that PostgREST accepts as an authenticated user (`auth.uid()` = userId).
 *
 * Prefer `SUPABASE_JWT_SIGNING_PRIVATE_JWK`; otherwise `SUPABASE_JWT_SECRET` (HS256).
 */
export async function mintSupabaseAuthenticatedJwt(
  userId: string,
  expiresInSec: number = 3600,
): Promise<string> {
  if (!userId?.trim()) {
    throw new Error('mintSupabaseAuthenticatedJwt: userId is required');
  }

  const jwkRaw = process.env.SUPABASE_JWT_SIGNING_PRIVATE_JWK?.trim();
  if (jwkRaw) {
    try {
      return await mintWithSigningKeyJwk(userId, expiresInSec);
    } catch (e) {
      if (e instanceof Error && e.message.startsWith('mintSupabaseAuthenticatedJwt:')) {
        throw e;
      }
      throw new Error(
        `mintSupabaseAuthenticatedJwt: failed to sign with SUPABASE_JWT_SIGNING_PRIVATE_JWK: ${e instanceof Error ? e.message : String(e)}`,
      );
    }
  }

  return mintWithHs256Secret(userId, expiresInSec);
}
