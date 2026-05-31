import { NextResponse } from 'next/server';

import {
  bootstrapLocalGuestSession,
  isLocalGuestAccessEnabled,
  safeGuestRedirectPath,
} from '@/lib/auth/local-mode/guest-access';
import { isLocalSqlitePersistence } from '@/lib/data-provider';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  if (!isLocalSqlitePersistence() || !isLocalGuestAccessEnabled()) {
    return NextResponse.json({ error: 'Local guest access is not enabled' }, { status: 404 });
  }

  const url = new URL(request.url);
  const nextPath = safeGuestRedirectPath(url.searchParams.get('next'));

  try {
    await bootstrapLocalGuestSession();
  } catch (error) {
    console.error('bootstrapLocalGuestSession failed:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Guest bootstrap failed' },
      { status: 500 },
    );
  }

  return NextResponse.redirect(new URL(nextPath, request.url));
}
