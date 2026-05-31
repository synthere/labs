import 'server-only';

import { SignJWT, jwtVerify } from 'jose';

import { LOCAL_AUTH_SESSION_COOKIE } from '@/lib/auth/local-mode/constants';
import { getLocalAuthSessionSecret } from '@/lib/auth/local-mode/session-secret';

export { LOCAL_AUTH_SESSION_COOKIE };

const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 30;

function secretKey(): Uint8Array {
  return new TextEncoder().encode(getLocalAuthSessionSecret());
}

export async function signLocalAuthSessionToken(input: {
  userId: string;
  email: string;
}): Promise<string> {
  return new SignJWT({ email: input.email })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(input.userId)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SEC}s`)
    .sign(secretKey());
}

export async function verifyLocalAuthSessionToken(
  token: string,
): Promise<{ userId: string; email: string } | null> {
  try {
    const { payload } = await jwtVerify(token, secretKey());
    const userId = payload.sub;
    const email = typeof payload.email === 'string' ? payload.email : '';
    if (!userId || !email) {
      return null;
    }
    return { userId, email };
  } catch {
    return null;
  }
}

export function localAuthSessionCookieOptions(): {
  httpOnly: boolean;
  secure: boolean;
  sameSite: 'lax';
  path: string;
  maxAge: number;
} {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_MAX_AGE_SEC,
  };
}
