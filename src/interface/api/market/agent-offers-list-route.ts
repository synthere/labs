import { NextResponse } from 'next/server';
import { requireMarketAgentApiKeyUser } from '@/interface/api/market/require-market-agent-api-key';
import { listSelfRecruitmentOffersUseCase } from '@/application/market/list-self-recruitment-offers';
import { runWithWorkflowDbClientAsync } from '@/lib/supabase/workflow-db-context';

export async function GET(req: Request) {
  const access = await requireMarketAgentApiKeyUser(req);
  if (access instanceof NextResponse) {
    return access;
  }

  try {
    const offers = await runWithWorkflowDbClientAsync(access.supabase, () =>
      listSelfRecruitmentOffersUseCase({ userId: access.userId }),
    );
    return NextResponse.json({ offers });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
