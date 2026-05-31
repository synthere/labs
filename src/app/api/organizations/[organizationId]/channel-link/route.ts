/**
 * @file route.ts
 * @brief 生成一次性 Discord 绑定码（创始人）
 */

import { NextResponse } from 'next/server';
import { createSupabaseServer } from '@/lib/supabase/server';

const CODE_LEN = 8;
const CODE_MAX_ATTEMPTS = 8;
const CODE_TTL_MS = 60 * 60 * 1000;

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function randomCode(): string {
  let s = '';
  for (let i = 0; i < CODE_LEN; i++) {
    s += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return s;
}

export async function POST(
  _req: Request,
  context: { params: Promise<{ organizationId: string }> },
) {
  const { organizationId } = await context.params;
  const orgId = organizationId?.trim() ?? '';
  if (!orgId) {
    return NextResponse.json({ error: 'organizationId required' }, { status: 400 });
  }

  const supabase = await createSupabaseServer();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { data: orgRow, error: orgErr } = await supabase
    .from('organizations')
    .select('id')
    .eq('id', orgId)
    .eq('founder_id', user.id)
    .maybeSingle();

  if (orgErr || !orgRow) {
    return NextResponse.json({ error: 'Organization not found or access denied' }, { status: 403 });
  }

  const expiresAt = new Date(Date.now() + CODE_TTL_MS).toISOString();

  for (let attempt = 0; attempt < CODE_MAX_ATTEMPTS; attempt++) {
    const code = randomCode();
    const { data, error } = await supabase
      .from('channel_link_codes')
      .insert({
        organization_id: orgId,
        code,
        expires_at: expiresAt,
      })
      .select('id, code, expires_at')
      .single();

    if (!error && data) {
      return NextResponse.json({
        code: data.code,
        expiresAt: data.expires_at,
      });
    }
    const msg = error?.message ?? '';
    if (!msg.includes('duplicate') && !msg.includes('unique')) {
      return NextResponse.json({ error: msg || 'Insert failed' }, { status: 500 });
    }
  }

  return NextResponse.json({ error: 'Could not generate unique code' }, { status: 500 });
}
