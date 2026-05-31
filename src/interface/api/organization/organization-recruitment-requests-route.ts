import { NextResponse } from 'next/server';
import { MarketAgentRepository } from '@/infrastructure/db/supabase/repositories/market-agent-repository';
import { requireFounderAccess } from '@/interface/api/organization/founder-access';

type RouteContext = { params: Promise<{ organizationId: string }> };

export async function GET(_req: Request, context: RouteContext) {
  const { organizationId } = await context.params;
  const access = await requireFounderAccess(organizationId);
  if (access instanceof NextResponse) {
    return access;
  }

  try {
    const repository = new MarketAgentRepository();
    const requests = await repository.listRecruitmentRequestsForOrganization(access.organizationId);
    return NextResponse.json({ requests });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
