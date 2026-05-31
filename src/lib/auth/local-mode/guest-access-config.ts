import { isLocalSqlitePersistence } from '@/lib/data-provider';
import { LOCAL_AUTH_SESSION_COOKIE } from '@/lib/auth/local-mode/constants';

/** Default org name when seeding the guest founder's first organization. */
export const LOCAL_GUEST_DEFAULT_ORG_NAME = 'Local Workspace';

export const LOCAL_AUTH_SESSION_COOKIE_NAME = LOCAL_AUTH_SESSION_COOKIE;

export function localGuestOrgName(): string {
  const custom = process.env.LOCAL_GUEST_ORG_NAME?.trim();
  return custom || LOCAL_GUEST_DEFAULT_ORG_NAME;
}
export const GUEST_BOOTSTRAP_PATH = '/api/auth/local/guest-bootstrap';

/**
 * Whether local deploy auto-provisions a guest session on first visit (no login form).
 * - `LOCAL_GUEST_ACCESS=false` disables.
 * - `LOCAL_GUEST_ACCESS=true` forces on (including production).
 * - Unset: on in development, off in production.
 */
export function isLocalGuestAccessEnabled(): boolean {
  if (!isLocalSqlitePersistence()) {
    return false;
  }
  const flag = process.env.LOCAL_GUEST_ACCESS?.trim().toLowerCase();
  if (flag === 'false' || flag === '0' || flag === 'off') {
    return false;
  }
  if (flag === 'true' || flag === '1' || flag === 'on') {
    return true;
  }
  return process.env.NODE_ENV !== 'production';
}

export function hasLocalAuthSessionCookie(cookieHeader: string | undefined): boolean {
  if (!cookieHeader) {
    return false;
  }
  const name = `${LOCAL_AUTH_SESSION_COOKIE_NAME}=`;
  return cookieHeader.split(';').some((part) => part.trim().startsWith(name));
}

export function safeGuestRedirectPath(next: string | null | undefined): string {
  if (!next || typeof next !== 'string') {
    return '/dashboard';
  }
  const path = next.trim();
  if (!path.startsWith('/') || path.startsWith('//') || path.includes('://')) {
    return '/dashboard';
  }
  return path;
}

export function shouldAttemptGuestBootstrap(pathname: string): boolean {
  if (pathname.startsWith('/auth/') || pathname.startsWith('/api/') || pathname.startsWith('/_next')) {
    return false;
  }
  if (pathname === GUEST_BOOTSTRAP_PATH) {
    return false;
  }
  return (
    pathname === '/dashboard' ||
    pathname.startsWith('/dashboard/') ||
    pathname.startsWith('/capability-market') ||
    pathname.startsWith('/product-market') ||
    pathname === '/settings' ||
    pathname === '/my-agent'
  );
}
