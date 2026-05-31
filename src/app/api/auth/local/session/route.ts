import { NextResponse } from 'next/server';

import { getLocalAuthUserFromCookies } from '@/lib/auth/local-mode/auth-service';
import { isLocalSqlitePersistence } from '@/lib/data-provider';

export const runtime = 'nodejs';

export async function GET() {
  if (!isLocalSqlitePersistence()) {
    return NextResponse.json({ error: 'Local auth is not enabled' }, { status: 404 });
  }

  const user = await getLocalAuthUserFromCookies();
  return NextResponse.json({ user });
}
