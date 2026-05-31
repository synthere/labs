import { NextResponse } from 'next/server';
import { createSupabaseServer } from '@/lib/supabase/server';
import { coordinateTaskDelivery } from '@/services/communication/task-coordination';
import { resolveActorEmployeeId } from '@/services/employee/actor-identity';
import { ensureServiceBusWired } from '@/services/messaging/service-bus';
import type { DeliveryMessage } from '@/types/communication';

function parseDelivery(body: unknown): DeliveryMessage | { error: string } {
  if (!body || typeof body !== 'object') {
    return { error: 'Body must be a JSON object' };
  }
  const b = body as Record<string, unknown>;
  const taskId = typeof b.taskId === 'string' ? b.taskId.trim() : '';
  const deliveryContent =
    typeof b.deliveryContent === 'string' ? b.deliveryContent.trim() : '';
  const selfEvaluation =
    typeof b.selfEvaluation === 'string' ? b.selfEvaluation.trim() : '';

  let deliveryTime: Date;
  if (b.deliveryTime instanceof Date) {
    deliveryTime = b.deliveryTime;
  } else if (typeof b.deliveryTime === 'string' || typeof b.deliveryTime === 'number') {
    deliveryTime = new Date(b.deliveryTime);
  } else {
    return { error: 'deliveryTime is required and must be a date string or ISO timestamp' };
  }
  if (Number.isNaN(deliveryTime.getTime())) {
    return { error: 'deliveryTime must be a valid date' };
  }

  if (!taskId) return { error: 'taskId is required' };
  if (!deliveryContent) return { error: 'deliveryContent is required' };
  if (!selfEvaluation) return { error: 'selfEvaluation is required' };

  let revisionRound: number | undefined;
  if (b.revisionRound !== undefined && b.revisionRound !== null) {
    if (typeof b.revisionRound !== 'number' || !Number.isInteger(b.revisionRound)) {
      return { error: 'revisionRound must be an integer when provided' };
    }
    if (b.revisionRound < 1) {
      return { error: 'revisionRound must be >= 1 when provided' };
    }
    revisionRound = b.revisionRound;
  }

  return {
    taskId,
    deliveryContent,
    deliveryTime,
    selfEvaluation,
    ...(revisionRound !== undefined ? { revisionRound } : {}),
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

  const parsed = parseDelivery(payload);
  if ('error' in parsed) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const actorEmployeeId = await resolveActorEmployeeId(supabase, user.id);
  if (!actorEmployeeId) {
    return NextResponse.json({ error: 'No linked employee identity' }, { status: 403 });
  }

  ensureServiceBusWired();
  const result = await coordinateTaskDelivery(actorEmployeeId, parsed);

  if (!result.success) {
    return NextResponse.json(
      { ok: false, error: result.error ?? 'Failed to send delivery' },
      { status: 409 },
    );
  }

  return NextResponse.json({ ok: true, messageId: result.messageId });
}
