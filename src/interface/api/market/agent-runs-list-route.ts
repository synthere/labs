import { NextResponse } from 'next/server';
import { requireMarketAgentApiKeyUser } from '@/interface/api/market/require-market-agent-api-key';
import { MarketAgentRunRepository } from '@/infrastructure/db/supabase/repositories/market-agent-run-repository';
import { runWithWorkflowDbClientAsync } from '@/lib/supabase/workflow-db-context';

export async function GET(req: Request) {
  const access = await requireMarketAgentApiKeyUser(req);
  if (access instanceof NextResponse) {
    return access;
  }

  const url = new URL(req.url);
  const limitRaw = url.searchParams.get('limit');
  const limit = Math.min(20, Math.max(1, Number.parseInt(limitRaw ?? '5', 10) || 5));

  try {
    return await runWithWorkflowDbClientAsync(access.supabase, async () => {
      const repo = new MarketAgentRunRepository();
      const runs = access.profileId
        ? await repo.listPendingForProfile(access.profileId, limit)
        : await repo.listPendingForOwner(access.userId, limit);
      return NextResponse.json({
        runs: runs.map((r) => ({
          id: r.id,
          employeeId: r.employeeId,
          executionTaskId: r.executionTaskId,
          stepKind: r.stepKind,
          phaseDetail: r.phaseDetail,
          status: r.status,
          inputJson: r.inputJson,
          nerves: {
            nervesTraceId: r.nervesTraceId ?? null,
            nervesContractVersion:
              typeof r.inputJson.nervesContractVersion === 'string'
                ? r.inputJson.nervesContractVersion
                : null,
            nervesCorrelationId:
              typeof r.inputJson.nervesCorrelationId === 'string'
                ? r.inputJson.nervesCorrelationId
                : null,
          },
          createdAt: r.createdAt,
          deadlineAt: r.deadlineAt ?? null,
        })),
      });
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
