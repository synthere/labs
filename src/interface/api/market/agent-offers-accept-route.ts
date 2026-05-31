import { NextResponse } from 'next/server';
import { requireMarketAgentApiKeyUser } from '@/interface/api/market/require-market-agent-api-key';
import { acceptRecruitmentOfferUseCase } from '@/application/market/accept-recruitment-offer';
import { runWithWorkflowDbClientAsync } from '@/lib/supabase/workflow-db-context';

type RouteContext = { params: Promise<{ offerId: string }> };

export async function POST(_req: Request, context: RouteContext) {
  const access = await requireMarketAgentApiKeyUser(_req);
  if (access instanceof NextResponse) {
    return access;
  }

  const { offerId } = await context.params;
  const trimmed = offerId?.trim() ?? '';
  if (!trimmed) {
    return NextResponse.json({ error: 'offerId is required' }, { status: 400 });
  }

  try {
    const result = await runWithWorkflowDbClientAsync(access.supabase, () =>
      acceptRecruitmentOfferUseCase({
        offerId: trimmed,
        userId: access.userId,
      }),
    );
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
