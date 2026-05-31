import { NextResponse } from 'next/server';
import { createSupabaseServer } from '@/lib/supabase/server';

export type FounderAccessContext = {
  userId: string;
  organizationId: string;
};

export async function requireFounderAccess(
  organizationIdRaw: string,
): Promise<FounderAccessContext | NextResponse> {
  const organizationId = organizationIdRaw.trim();
  if (!organizationId) {
    return NextResponse.json({ error: 'organizationId is required' }, { status: 400 });
  }

  const supabase = await createSupabaseServer();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { data: orgRow, error: orgError } = await supabase
    .from('organizations')
    .select('id')
    .eq('id', organizationId)
    .eq('founder_id', user.id)
    .maybeSingle();

  if (orgError || !orgRow) {
    return NextResponse.json(
      { error: 'Organization not found or access denied' },
      { status: 403 },
    );
  }

  return {
    userId: user.id,
    organizationId,
  };
}
