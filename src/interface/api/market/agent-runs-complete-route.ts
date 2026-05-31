import { NextResponse } from 'next/server';
import { requireMarketAgentApiKeyUser } from '@/interface/api/market/require-market-agent-api-key';
import { runWithWorkflowDbClientAsync } from '@/lib/supabase/workflow-db-context';
import { completePlannerMarketAgentRunUseCase } from '@/application/market/complete-planner-market-agent-run';
import { completeWriterMarketAgentRunUseCase } from '@/application/market/complete-writer-market-agent-run';
import { completeVisualMarketAgentRunUseCase } from '@/application/market/complete-visual-market-agent-run';
import { MarketAgentRunRepository } from '@/infrastructure/db/supabase/repositories/market-agent-run-repository';
import { CONTENT_PHASE_DETAIL } from '@/types/workflow-phase';

type RouteContext = { params: Promise<{ runId: string }> };

export async function POST(req: Request, context: RouteContext) {
  const access = await requireMarketAgentApiKeyUser(req);
  if (access instanceof NextResponse) {
    return access;
  }

  const { runId } = await context.params;
  if (!runId?.trim()) {
    return NextResponse.json({ error: 'runId is required' }, { status: 400 });
  }

  return runWithWorkflowDbClientAsync(access.supabase, async () => {
    const runRepository = new MarketAgentRunRepository();
    const run = await runRepository.findByIdForOwner(runId.trim(), access.userId);
    if (!run) {
      return NextResponse.json({ error: 'run not found' }, { status: 404 });
    }

    let payload: unknown = {};
    try {
      payload = await req.json();
    } catch {
      payload = {};
    }
    const body = (payload ?? {}) as Record<string, unknown>;
    const text =
      typeof body.text === 'string'
        ? body.text
        : Array.isArray(body.images)
          ? JSON.stringify(
              body.images.filter((x) => typeof x === 'string' && x.trim() !== '').map((x) => String(x)),
            )
          : '';

    try {
      let result: unknown = {};
      const { stepKind, phaseDetail } = run;
      if (stepKind === 'plan' && phaseDetail === CONTENT_PHASE_DETAIL.planTopic) {
        result = await completePlannerMarketAgentRunUseCase({
          runId: runId.trim(),
          ownerUserId: access.userId,
          responseText: text,
        });
      } else if (stepKind === 'build' && phaseDetail === CONTENT_PHASE_DETAIL.buildArticle) {
        result = await completeWriterMarketAgentRunUseCase({
          runId: runId.trim(),
          ownerUserId: access.userId,
          responseText: text,
        });
      } else if (stepKind === 'build' && phaseDetail === CONTENT_PHASE_DETAIL.buildVisual) {
        result = await completeVisualMarketAgentRunUseCase({
          runId: runId.trim(),
          ownerUserId: access.userId,
          responseText: text,
        });
      } else {
        return NextResponse.json(
          { error: `Unsupported step_kind/phase_detail: ${stepKind}/${phaseDetail}` },
          { status: 400 },
        );
      }
      if (!result || typeof result !== 'object') {
        return NextResponse.json({ error: 'Invalid completion result' }, { status: 500 });
      }

      return NextResponse.json({
        ...(result as Record<string, unknown>),
        nervesCompletedAt: new Date().toISOString(),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return NextResponse.json({ error: message }, { status: 400 });
    }
  });
}
