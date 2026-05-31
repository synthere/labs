import { NextResponse } from 'next/server';
import { isLocalSqlitePersistence } from '@/lib/data-provider';
import { createSupabaseServer } from '@/lib/supabase/server';

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);

  if (isLocalSqlitePersistence()) {
    const msg = encodeURIComponent('OAuth is not available in local deployment mode. Use email and password.');
    return NextResponse.redirect(`${origin}/auth/login?error=${msg}`);
  }
  const code = searchParams.get('code');
  const error = searchParams.get('error');
  const errorDescription = searchParams.get('error_description');

  // OAuth provider returned an error
  if (error) {
    const msg = encodeURIComponent(errorDescription ?? error);
    return NextResponse.redirect(`${origin}/auth/login?error=${msg}`);
  }

  // Exchange the authorization code for a session (PKCE flow)
  if (code) {
    const supabase = await createSupabaseServer();
    const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
    if (!exchangeError) {
      return NextResponse.redirect(`${origin}/dashboard`);
    }
    console.error('OAuth code exchange failed:', exchangeError.message);
  }

  return NextResponse.redirect(`${origin}/auth/login?error=auth_failed`);
}
