import { NextResponse } from 'next/server';
import { authorizeInternalWorker } from '@/lib/server/internal-worker-auth';
import { drainOrganizationMetricsJobsUseCase } from '@/application/metrics/drain-organization-metrics-jobs';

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
  const result = await drainOrganizationMetricsJobsUseCase(parseLimit(body.limit));
  return NextResponse.json(result, { status: 200 });
}
