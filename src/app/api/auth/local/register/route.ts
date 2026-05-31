import { NextResponse } from 'next/server';

import { registerWithLocalCredentials } from '@/lib/auth/local-mode/auth-service';
import { isLocalSqlitePersistence } from '@/lib/data-provider';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  if (!isLocalSqlitePersistence()) {
    return NextResponse.json({ error: 'Local auth is not enabled' }, { status: 404 });
  }

  const body = (await request.json().catch(() => ({}))) as { email?: string; password?: string };
  const email = typeof body.email === 'string' ? body.email : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!email.trim() || !password) {
    return NextResponse.json({ error: 'Email and password are required' }, { status: 400 });
  }
  if (password.length < 6) {
    return NextResponse.json({ error: 'Password must be at least 6 characters' }, { status: 400 });
  }

  const result = await registerWithLocalCredentials({ email, password });
  if ('error' in result) {
    return NextResponse.json({ error: result.error }, { status: 409 });
  }

  return NextResponse.json({ user: result.user });
}
