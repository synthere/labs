import { NextResponse } from 'next/server';
import { createSupabaseServer } from '@/lib/supabase/server';
import { coordinateTaskFeedback } from '@/services/communication/task-coordination';
import { resolveActorEmployeeId } from '@/services/employee/actor-identity';
import { ensureServiceBusWired } from '@/services/messaging/service-bus';
import type { FeedbackMessage } from '@/types/communication';

function parseFeedback(body: unknown): FeedbackMessage | { error: string } {
  if (!body || typeof body !== 'object') {
    return { error: 'Body must be a JSON object' };
  }
  const b = body as Record<string, unknown>;
  const taskId = typeof b.taskId === 'string' ? b.taskId.trim() : '';
  const feedbackContent =
    typeof b.feedbackContent === 'string' ? b.feedbackContent.trim() : '';
  const revisionSuggestions =
    typeof b.revisionSuggestions === 'string' ? b.revisionSuggestions.trim() : '';

  const acceptanceStatus = b.acceptanceStatus;
  const validStatus =
    acceptanceStatus === 'accepted' || acceptanceStatus === 'rejected';

  if (!taskId) return { error: 'taskId is required' };
  if (!feedbackContent) return { error: 'feedbackContent is required' };
  if (!revisionSuggestions) return { error: 'revisionSuggestions is required' };
  if (!validStatus) {
    return { error: 'acceptanceStatus must be accepted or rejected' };
  }

  let peerRating: number | undefined;
  if (b.peerRating !== undefined && b.peerRating !== null) {
    if (typeof b.peerRating !== 'number' || !Number.isInteger(b.peerRating)) {
      return { error: 'peerRating must be an integer when provided' };
    }
    if (b.peerRating < 1 || b.peerRating > 5) {
      return { error: 'peerRating must be from 1 to 5 when provided' };
    }
    peerRating = b.peerRating;
  }

  return {
    taskId,
    feedbackContent,
    revisionSuggestions,
    acceptanceStatus,
    ...(peerRating !== undefined ? { peerRating } : {}),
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

  const parsed = parseFeedback(payload);
  if ('error' in parsed) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const actorEmployeeId = await resolveActorEmployeeId(supabase, user.id);
  if (!actorEmployeeId) {
    return NextResponse.json({ error: 'No linked employee identity' }, { status: 403 });
  }

  ensureServiceBusWired();
  const result = await coordinateTaskFeedback(actorEmployeeId, parsed);

  if (!result.success) {
    return NextResponse.json(
      { ok: false, error: result.error ?? 'Failed to send feedback' },
      { status: 409 },
    );
  }

  return NextResponse.json({ ok: true, messageId: result.messageId });
}
