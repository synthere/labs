import { createInternalWorkerSupabaseClient } from '@/lib/supabase/integration-clients';
import { runWithWorkflowDbClientAsync } from '@/lib/supabase/workflow-db-context';
import { drainTaskRunJobsUseCase } from '@/application/execution/drain-task-run-jobs';
import { NextResponse } from 'next/server';

export async function POST(req: Request) {
  const url = new URL(req.url);
  const limit = Number(url.searchParams.get('limit') ?? '5');

  const supabase = await createInternalWorkerSupabaseClient();
  const result = await runWithWorkflowDbClientAsync(supabase, () =>
    drainTaskRunJobsUseCase(limit),
  );

  return NextResponse.json(result, { status: 200 });
}
