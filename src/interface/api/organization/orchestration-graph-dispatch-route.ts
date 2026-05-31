import { NextResponse } from 'next/server';
import { dispatchOrchestrationTaskUseCase } from '@/application/execution/dispatch-execution-task';
import { requireFounderAccess } from '@/interface/api/organization/founder-access';

type RouteContext = { params: Promise<{ organizationId: string }> };

export async function POST(req: Request, context: RouteContext) {
  const { organizationId } = await context.params;
  const access = await requireFounderAccess(organizationId);
  if (access instanceof NextResponse) {
    return access;
  }

  let payload: unknown;
  try {
    payload = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const body = (payload ?? {}) as Record<string, unknown>;

  try {
    const result = await dispatchOrchestrationTaskUseCase({
      organizationId: access.organizationId,
      requestedByUserId: access.userId,
      taskId: typeof body.taskId === 'string' ? body.taskId : '',
    });
    return NextResponse.json({ ok: true, result });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
