import { drainOrchestrationGraphTasksUseCase } from '@/application/execution/drain-orchestration-graph-tasks';
import { processAiHeadRemindersUseCase } from '@/application/ai-head/process-ai-head-reminders';
import { authorizeInternalWorker } from '@/lib/server/internal-worker-auth';
import { NextResponse } from 'next/server';

type DrainBody = {
  limit?: unknown;
};

function parseLimit(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  return 5;
}

export async function POST(req: Request) {
  const authError = authorizeInternalWorker(req);
  if (authError) {
    return NextResponse.json({ error: authError }, { status: 401 });
  }

  let payload: unknown = undefined;
  try {
    payload = await req.json();
  } catch {
    // Empty body is fine; default limit will be used.
  }

  const body = (payload ?? {}) as DrainBody;
  const aiHeadLimit = parseLimit(body.limit);
  await processAiHeadRemindersUseCase({ limit: aiHeadLimit });
  const result = await drainOrchestrationGraphTasksUseCase(aiHeadLimit);
  return NextResponse.json(result, { status: 200 });
}
