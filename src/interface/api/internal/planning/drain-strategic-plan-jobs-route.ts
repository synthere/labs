import { drainStrategicPlanJobsUseCase } from '@/application/planning/drain-strategic-plan-jobs';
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
    // Empty body is fine.
  }

  const body = (payload ?? {}) as DrainBody;
  const aiHeadLimit = parseLimit(body.limit);
  await processAiHeadRemindersUseCase({ limit: aiHeadLimit });
  const result = await drainStrategicPlanJobsUseCase(aiHeadLimit);
  return NextResponse.json(result, { status: 200 });
}
