import { NextResponse } from 'next/server';
import { createSupabaseServer } from '@/lib/supabase/server';
import { coordinateTaskAssignment } from '@/services/communication/task-coordination';
import { resolveActorEmployeeId } from '@/services/employee/actor-identity';
import { ensureServiceBusWired } from '@/services/messaging/service-bus';
import type { TaskAssignmentMessage } from '@/types/communication';

function parseTaskAssignment(body: unknown): TaskAssignmentMessage | { error: string } {
  if (!body || typeof body !== 'object') {
    return { error: 'Body must be a JSON object' };
  }
  const b = body as Record<string, unknown>;
  const taskId = typeof b.taskId === 'string' ? b.taskId.trim() : '';
  const initiatorId = typeof b.initiatorId === 'string' ? b.initiatorId.trim() : '';
  const receiverId = typeof b.receiverId === 'string' ? b.receiverId.trim() : '';
  const taskDescription =
    typeof b.taskDescription === 'string' ? b.taskDescription.trim() : '';
  const acceptanceCriteria =
    typeof b.acceptanceCriteria === 'string' ? b.acceptanceCriteria.trim() : '';

  let deadline: Date;
  if (b.deadline instanceof Date) {
    deadline = b.deadline;
  } else if (typeof b.deadline === 'string' || typeof b.deadline === 'number') {
    deadline = new Date(b.deadline);
  } else {
    return { error: 'deadline is required and must be a date string or ISO timestamp' };
  }
  if (Number.isNaN(deadline.getTime())) {
    return { error: 'deadline must be a valid date' };
  }

  if (!taskId) return { error: 'taskId is required' };
  if (!initiatorId) return { error: 'initiatorId is required' };
  if (!receiverId) return { error: 'receiverId is required' };
  if (!taskDescription) return { error: 'taskDescription is required' };
  if (!acceptanceCriteria) return { error: 'acceptanceCriteria is required' };

  return {
    taskId,
    initiatorId,
    receiverId,
    taskDescription,
    deadline,
    acceptanceCriteria,
  };
}

export async function POST(req: Request) {
  const supabase = await createSupabaseServer();

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let payload: unknown;
  try {
    payload = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = parseTaskAssignment(payload);
  if ('error' in parsed) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const actorEmployeeId = await resolveActorEmployeeId(supabase, user.id);
  if (!actorEmployeeId) {
    return NextResponse.json({ error: 'No linked employee identity' }, { status: 403 });
  }

  ensureServiceBusWired();
  const result = await coordinateTaskAssignment(actorEmployeeId, parsed);

  if (!result.success) {
    return NextResponse.json(
      { ok: false, error: result.error ?? 'Failed to send assignment' },
      { status: 409 },
    );
  }

  return NextResponse.json({ ok: true, messageId: result.messageId });
}
