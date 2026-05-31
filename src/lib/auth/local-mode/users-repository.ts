import 'server-only';

import { randomUUID } from 'node:crypto';

import { getSqliteDatabase } from '@/infrastructure/db/sqlite/database';
import { hashLocalAuthPassword, verifyLocalAuthPassword } from '@/lib/auth/local-mode/password';
import type { LocalAuthUserRecord } from '@/lib/auth/local-mode/types';

/** Fixed email for auto-provisioned local guest (see guest-access bootstrap). */
export const LOCAL_GUEST_USER_EMAIL = 'guest@local';

function mapRow(row: Record<string, unknown>): LocalAuthUserRecord {
  return {
    id: String(row.id),
    email: String(row.email),
    created_at: String(row.created_at),
  };
}

export function findLocalAuthUserByEmail(email: string): (LocalAuthUserRecord & { password_hash: string }) | null {
  const db = getSqliteDatabase();
  const row = db
    .prepare(
      `SELECT id, email, password_hash, created_at FROM local_auth_users WHERE email = ? COLLATE NOCASE LIMIT 1`,
    )
    .get(email.trim().toLowerCase()) as Record<string, unknown> | undefined;
  if (!row) {
    return null;
  }
  return { ...mapRow(row), password_hash: String(row.password_hash) };
}

export function findLocalAuthUserById(id: string): LocalAuthUserRecord | null {
  const db = getSqliteDatabase();
  const row = db
    .prepare(`SELECT id, email, created_at FROM local_auth_users WHERE id = ? LIMIT 1`)
    .get(id) as Record<string, unknown> | undefined;
  return row ? mapRow(row) : null;
}

export function findOrCreateLocalGuestUser(email: string = LOCAL_GUEST_USER_EMAIL): LocalAuthUserRecord {
  const existing = findLocalAuthUserByEmail(email);
  if (existing) {
    const { password_hash: _ignored, ...user } = existing;
    return user;
  }
  return createLocalAuthUser({ email, password: randomUUID() });
}

export function createLocalAuthUser(input: { email: string; password: string }): LocalAuthUserRecord {
  const email = input.email.trim().toLowerCase();
  const db = getSqliteDatabase();
  const existing = findLocalAuthUserByEmail(email);
  if (existing) {
    throw new Error('EMAIL_ALREADY_REGISTERED');
  }
  const id = randomUUID();
  const passwordHash = hashLocalAuthPassword(input.password);
  db.prepare(
    `INSERT INTO local_auth_users (id, email, password_hash, created_at, updated_at)
     VALUES (?, ?, ?, datetime('now'), datetime('now'))`,
  ).run(id, email, passwordHash);
  const created = findLocalAuthUserById(id);
  if (!created) {
    throw new Error('Failed to create local auth user');
  }
  return created;
}

export function verifyLocalAuthCredentials(
  email: string,
  password: string,
): LocalAuthUserRecord | null {
  const row = findLocalAuthUserByEmail(email);
  if (!row || !verifyLocalAuthPassword(password, row.password_hash)) {
    return null;
  }
  const { password_hash: _ignored, ...user } = row;
  return user;
}
