import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

import {
  GUEST_BOOTSTRAP_PATH,
  hasLocalAuthSessionCookie,
  isLocalGuestAccessEnabled,
  safeGuestRedirectPath,
  shouldAttemptGuestBootstrap,
} from '@/lib/auth/local-mode/guest-access-config';

export function middleware(request: NextRequest) {
  if (!isLocalGuestAccessEnabled()) {
    return NextResponse.next();
  }

  const { pathname } = request.nextUrl;
  if (!shouldAttemptGuestBootstrap(pathname)) {
    return NextResponse.next();
  }

  const cookieHeader = request.headers.get('cookie') ?? undefined;
  if (hasLocalAuthSessionCookie(cookieHeader)) {
    return NextResponse.next();
  }

  const bootstrapUrl = request.nextUrl.clone();
  bootstrapUrl.pathname = GUEST_BOOTSTRAP_PATH;
  bootstrapUrl.search = '';
  bootstrapUrl.searchParams.set('next', safeGuestRedirectPath(pathname + request.nextUrl.search));
  return NextResponse.redirect(bootstrapUrl);
}

export const config = {
  matcher: [
    '/dashboard/:path*',
    '/capability-market/:path*',
    '/product-market/:path*',
    '/settings',
    '/my-agent',
  ],
};
