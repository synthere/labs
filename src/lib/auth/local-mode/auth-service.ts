import 'server-only';

import type { User } from '@supabase/supabase-js';
import { cookies } from 'next/headers';

import {
  createLocalAuthUser,
  findLocalAuthUserById,
  verifyLocalAuthCredentials,
} from '@/lib/auth/local-mode/users-repository';
import {
  LOCAL_AUTH_SESSION_COOKIE,
  localAuthSessionCookieOptions,
  signLocalAuthSessionToken,
  verifyLocalAuthSessionToken,
} from '@/lib/auth/local-mode/session-token';
import { toSupabaseAuthUser } from '@/lib/auth/local-mode/types';
import { ensureUserSignupCredits } from '@/services/finance/finance';

export async function getLocalAuthUserFromCookies(): Promise<User | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(LOCAL_AUTH_SESSION_COOKIE)?.value;
  if (!token) {
    return null;
  }
  const claims = await verifyLocalAuthSessionToken(token);
  if (!claims) {
    return null;
  }
  const record = findLocalAuthUserById(claims.userId);
  if (!record) {
    return null;
  }
  return toSupabaseAuthUser(record);
}

export async function establishLocalAuthSession(userId: string): Promise<User> {
  const record = findLocalAuthUserById(userId);
  if (!record) {
    throw new Error('User not found');
  }
  const token = await signLocalAuthSessionToken({ userId: record.id, email: record.email });
  const cookieStore = await cookies();
  cookieStore.set(LOCAL_AUTH_SESSION_COOKIE, token, localAuthSessionCookieOptions());
  try {
    await ensureUserSignupCredits({
      userId: record.id,
      userCreatedAt: record.created_at,
    });
  } catch (error) {
    console.error('ensureUserSignupCredits failed:', error);
  }
  return toSupabaseAuthUser(record);
}

export async function clearLocalAuthSession(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(LOCAL_AUTH_SESSION_COOKIE, '', { ...localAuthSessionCookieOptions(), maxAge: 0 });
}

export async function loginWithLocalCredentials(input: {
  email: string;
  password: string;
}): Promise<{ user: User } | { error: string }> {
  const record = verifyLocalAuthCredentials(input.email, input.password);
  if (!record) {
    return { error: 'Invalid email or password' };
  }
  const user = await establishLocalAuthSession(record.id);
  return { user };
}

export async function registerWithLocalCredentials(input: {
  email: string;
  password: string;
}): Promise<{ user: User } | { error: string }> {
  try {
    const record = createLocalAuthUser(input);
    const user = await establishLocalAuthSession(record.id);
    return { user };
  } catch (error) {
    if (error instanceof Error && error.message === 'EMAIL_ALREADY_REGISTERED') {
      return { error: 'Email is already registered' };
    }
    throw error;
  }
}
