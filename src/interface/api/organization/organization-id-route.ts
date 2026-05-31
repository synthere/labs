import { NextResponse } from 'next/server';

import { deleteOrganizationUseCase } from '@/application/organization/delete-organization';
import { createSupabaseServer } from '@/lib/supabase/server';

type RouteContext = { params: Promise<{ organizationId: string }> };

export async function DELETE(_req: Request, context: RouteContext) {
  const supabase = await createSupabaseServer();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { organizationId } = await context.params;

  try {
    await deleteOrganizationUseCase({
      supabase,
      organizationId,
      founderId: user.id,
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const status = message === 'Organization not found or access denied' ? 404 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
