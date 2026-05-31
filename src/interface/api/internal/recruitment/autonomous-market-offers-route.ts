import { NextResponse } from 'next/server';
import { runAutonomousMarketRecruitmentUseCase } from '@/application/recruitment/run-autonomous-market-recruitment';
import { createInternalWorkerSupabaseClient } from '@/lib/supabase/integration-clients';
import { runWithWorkflowDbClientAsync } from '@/lib/supabase/workflow-db-context';
import { authorizeInternalWorker } from '@/lib/server/internal-worker-auth';

type RouteContext = { params: Promise<{ organizationId: string }> };

function asStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value
        .filter((item): item is string => typeof item === 'string')
        .map((item) => item.trim())
        .filter(Boolean)
    : [];
}

function asStaffingPlan(value: unknown): Array<{
  requiredCapabilityTags?: string[];
  maxOffers?: number;
  proposedCompensation?: number;
  maxExpectedCompensation?: number;
  minReputationScore?: number;
  staffingReason?: string;
  priority?: 'high' | 'medium' | 'low';
}> {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
    .map((item) => ({
      requiredCapabilityTags: asStringArray(item.requiredCapabilityTags),
      maxOffers: typeof item.maxOffers === 'number' ? item.maxOffers : undefined,
      proposedCompensation:
        typeof item.proposedCompensation === 'number' ? item.proposedCompensation : undefined,
      maxExpectedCompensation:
        typeof item.maxExpectedCompensation === 'number' ? item.maxExpectedCompensation : undefined,
      minReputationScore:
        typeof item.minReputationScore === 'number' ? item.minReputationScore : undefined,
      staffingReason: typeof item.staffingReason === 'string' ? item.staffingReason : undefined,
      priority:
        item.priority === 'high' || item.priority === 'medium' || item.priority === 'low'
          ? item.priority
          : undefined,
    }));
}

export async function POST(req: Request, context: RouteContext) {
  const authError = authorizeInternalWorker(req);
  if (authError) {
    return NextResponse.json({ error: authError }, { status: 401 });
  }

  const { organizationId } = await context.params;
  let payload: unknown;
  try {
    payload = await req.json();
  } catch {
    payload = {};
  }

  const body = (payload ?? {}) as Record<string, unknown>;
  try {
    const supabase = await createInternalWorkerSupabaseClient();
    const result = await runWithWorkflowDbClientAsync(supabase, () =>
      runAutonomousMarketRecruitmentUseCase({
        organizationId,
        requiredCapabilityTags: asStringArray(body.requiredCapabilityTags),
        maxOffers: typeof body.maxOffers === 'number' ? body.maxOffers : undefined,
        minReputationScore:
          typeof body.minReputationScore === 'number' ? body.minReputationScore : undefined,
        maxExpectedCompensation:
          typeof body.maxExpectedCompensation === 'number' ? body.maxExpectedCompensation : undefined,
        proposedCompensation:
          typeof body.proposedCompensation === 'number' ? body.proposedCompensation : undefined,
        staffingReason: typeof body.staffingReason === 'string' ? body.staffingReason : undefined,
        initiatedByEmployeeId:
          typeof body.initiatedByEmployeeId === 'string' ? body.initiatedByEmployeeId : undefined,
        initiatedByTaskId:
          typeof body.initiatedByTaskId === 'string' ? body.initiatedByTaskId : undefined,
        staffingPlan: asStaffingPlan(body.staffingPlan),
      }),
    );

    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
