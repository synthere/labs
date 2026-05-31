import { NextResponse } from 'next/server';
import {
  generateStrategicPlanUseCase,
  normalizeStrategicPlanOutputLocale,
} from '@/application/planning/generate-strategic-plan';
import { getLatestStrategicPlanUseCase } from '@/application/planning/get-latest-strategic-plan';
import { submitStrategicPlanJobUseCase } from '@/application/planning/submit-strategic-plan-job';
import { requireFounderAccess } from '@/interface/api/organization/founder-access';

type RouteContext = { params: Promise<{ organizationId: string }> };

export async function GET(_req: Request, context: RouteContext) {
  const { organizationId } = await context.params;
  const access = await requireFounderAccess(organizationId);
  if (access instanceof NextResponse) {
    return access;
  }

  try {
    const strategicPlan = await getLatestStrategicPlanUseCase({
      organizationId: access.organizationId,
    });
    return NextResponse.json({ strategicPlan });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: Request, context: RouteContext) {
  const { organizationId } = await context.params;
  const access = await requireFounderAccess(organizationId);
  if (access instanceof NextResponse) {
    return access;
  }

  let payload: unknown = {};
  try {
    payload = await req.json();
  } catch {
    payload = {};
  }

  const body = (payload ?? {}) as Record<string, unknown>;
  const mode = typeof body.mode === 'string' ? body.mode.trim().toLowerCase() : '';
  const explicitSync = body.async === false || mode === 'sync';
  const asyncMode = !explicitSync;
  const planningHorizon =
    typeof body.planningHorizon === 'string' ? body.planningHorizon : '30d';
  const generatedByEmployeeId =
    typeof body.generatedByEmployeeId === 'string' && body.generatedByEmployeeId.trim() !== ''
      ? body.generatedByEmployeeId.trim()
      : null;
  const outputLocale = normalizeStrategicPlanOutputLocale(body.outputLocale ?? body.locale);
  const regenerateFromRejectedPlanId =
    typeof body.regenerateFromRejectedPlanId === 'string' &&
    body.regenerateFromRejectedPlanId.trim() !== ''
      ? body.regenerateFromRejectedPlanId.trim()
      : undefined;

  try {
    if (asyncMode) {
      const queued = await submitStrategicPlanJobUseCase({
        organizationId: access.organizationId,
        requestedByUserId: access.userId,
        planningHorizon,
        generatedByEmployeeId,
        outputLocale,
      });
      return NextResponse.json(queued.body, { status: queued.status });
    }

    const strategicPlan = await generateStrategicPlanUseCase({
      organizationId: access.organizationId,
      planningHorizon,
      generatedByEmployeeId,
      outputLocale,
      regenerateFromRejectedPlanId,
    });

    return NextResponse.json({
      strategicPlan,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const status = message.includes('without an active organization charter') ? 409 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
