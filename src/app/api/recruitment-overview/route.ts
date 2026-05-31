import { NextResponse } from 'next/server';

import { loadFounderContext } from '@/lib/app-shell/load-founder-context';
import { loadRecruitmentDashboard } from '@/services/recruitment/load-recruitment-dashboard';

export async function GET() {
  const { supabase, userId, organizations } = await loadFounderContext({
    includeOrganizations: true,
  });
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const payload = await loadRecruitmentDashboard({ supabase, organizations });
    return NextResponse.json(payload);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
