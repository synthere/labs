/**
 * @file route.ts
 * @brief 撤销（解绑）单个通道安装
 */

import { NextResponse } from 'next/server';
import { createSupabaseServer } from '@/lib/supabase/server';

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ organizationId: string; installationId: string }> },
) {
  const { organizationId, installationId } = await context.params;
  const orgId = organizationId?.trim() ?? '';
  const instId = installationId?.trim() ?? '';
  if (!orgId || !instId) {
    return NextResponse.json({ error: 'organizationId and installationId required' }, { status: 400 });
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

  const { data: updated, error } = await supabase
    .from('channel_installations')
    .update({ status: 'revoked', updated_at: new Date().toISOString() })
    .eq('id', instId)
    .eq('organization_id', orgId)
    .select('id')
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  if (!updated) {
    return NextResponse.json({ error: 'Installation not found' }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
