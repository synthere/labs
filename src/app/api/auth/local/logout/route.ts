import { NextResponse } from 'next/server';

import { clearLocalAuthSession } from '@/lib/auth/local-mode/auth-service';
import { isLocalSqlitePersistence } from '@/lib/data-provider';

export const runtime = 'nodejs';

export async function POST() {
  if (!isLocalSqlitePersistence()) {
    return NextResponse.json({ error: 'Local auth is not enabled' }, { status: 404 });
  }

  await clearLocalAuthSession();
  return NextResponse.json({ ok: true });
}
