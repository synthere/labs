/**
 * @file route.ts
 * @brief 列出组织的通道安装（Discord 等）
 */

import { NextResponse } from 'next/server';
import { createSupabaseServer } from '@/lib/supabase/server';

export async function GET(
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

  const { data: rows, error } = await supabase
    .from('channel_installations')
    .select('id, provider, external_team_id, status, default_channel_id, metadata, created_at, updated_at')
    .eq('organization_id', orgId)
    .order('created_at', { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const installations = (rows ?? []).map((r: Record<string, unknown>) => ({
    id: r.id,
    provider: r.provider,
    externalTeamId: r.external_team_id,
    status: r.status,
    defaultChannelId: r.default_channel_id,
    metadata: r.metadata,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));

  return NextResponse.json({ installations });
}
