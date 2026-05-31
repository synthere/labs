import { NextResponse } from 'next/server';
import { approveStrategicPlanUseCase } from '@/application/planning/approve-strategic-plan';
import { rejectStrategicPlanUseCase } from '@/application/planning/reject-strategic-plan';
import { requireFounderAccess } from '@/interface/api/organization/founder-access';

type RouteContext = { params: Promise<{ organizationId: string; planId: string }> };

export async function POST(req: Request, context: RouteContext) {
  const { organizationId, planId } = await context.params;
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
  const decision = typeof body.decision === 'string' ? body.decision.trim().toLowerCase() : '';

  try {
    if (decision === 'approve') {
      const { strategicPlan, orchestrationGraph, orchestrationGraphError } = await approveStrategicPlanUseCase({
        organizationId: access.organizationId,
        planId,
        approverUserId: access.userId,
      });

      return NextResponse.json({
        strategicPlan,
        orchestrationGraph,
        ...(orchestrationGraphError ? { orchestrationGraphError } : {}),
      });
    }

    if (decision === 'reject') {
      const strategicPlan = await rejectStrategicPlanUseCase({
        organizationId: access.organizationId,
        planId,
        approverUserId: access.userId,
        reason: typeof body.reason === 'string' ? body.reason : '',
      });

      return NextResponse.json({
        strategicPlan,
      });
    }

    return NextResponse.json({ error: 'decision must be approve or reject' }, { status: 400 });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const status =
      message.includes('not found')
        ? 404
        : message.includes('pending strategic plans')
          ? 409
          : message.includes('approved strategic plan')
            ? 409
            : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
