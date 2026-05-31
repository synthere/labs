import { submitStrategicPlanJobUseCase } from '@/application/planning/submit-strategic-plan-job';
import { getWorkflowDbClientOrServer } from '@/lib/supabase/workflow-db-context';
import type { OrganizationDashboardMetrics } from '@/types/organization-metrics';

export type StrategicReplanTriggerResult = {
  triggered: boolean;
  deduped: boolean;
  reasons: string[];
  jobId?: string;
};

function buildTriggerReasons(input: {
  current: OrganizationDashboardMetrics;
  previous?: OrganizationDashboardMetrics | null;
}): string[] {
  const reasons: string[] = [];
  if (input.current.activityScore < 35) {
    reasons.push('activity_score_low');
  }
  if (input.current.governanceClosureRate < 0.45) {
    reasons.push('governance_closure_low');
  }
  if (input.current.taskDiversityIndex < 0.2) {
    reasons.push('task_diversity_low');
  }
  if (input.previous) {
    const activityDrop = input.previous.activityScore - input.current.activityScore;
    if (activityDrop >= 10) {
      reasons.push('activity_score_drop');
    }
    const closureDrop =
      input.previous.governanceClosureRate - input.current.governanceClosureRate;
    if (closureDrop >= 0.15) {
      reasons.push('governance_closure_drop');
    }
  }
  return [...new Set(reasons)];
}

export async function triggerStrategicReplanFromMetricsUseCase(input: {
  organizationId: string;
  currentMetrics: OrganizationDashboardMetrics;
  previousMetrics?: OrganizationDashboardMetrics | null;
  planningHorizon?: string;
}): Promise<StrategicReplanTriggerResult> {
  const reasons = buildTriggerReasons({
    current: input.currentMetrics,
    previous: input.previousMetrics,
  });
  if (reasons.length === 0) {
    return { triggered: false, deduped: false, reasons };
  }

  const supabase = await getWorkflowDbClientOrServer();
  const cooldownMs = Number(process.env.METRICS_REPLAN_COOLDOWN_MS ?? 6 * 60 * 60 * 1000);
  const { data: latestJobRow } = await supabase
    .from('strategic_plan_jobs')
    .select('created_at')
    .eq('organization_id', input.organizationId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  const latestJobCreatedAt =
    typeof (latestJobRow as Record<string, unknown> | null)?.created_at === 'string'
      ? new Date((latestJobRow as Record<string, unknown>).created_at as string).getTime()
      : NaN;
  if (Number.isFinite(latestJobCreatedAt) && Date.now() - latestJobCreatedAt < cooldownMs) {
    return { triggered: false, deduped: false, reasons: [...reasons, 'cooldown_active'] };
  }

  const { data: orgRow, error: orgError } = await supabase
    .from('organizations')
    .select('founder_id')
    .eq('id', input.organizationId)
    .maybeSingle();
  if (orgError || !orgRow) {
    return { triggered: false, deduped: false, reasons };
  }
  const founderId = ((orgRow as Record<string, unknown>).founder_id as string | null)?.trim() ?? '';
  if (!founderId) {
    return { triggered: false, deduped: false, reasons };
  }

  const planningHorizon = input.planningHorizon?.trim() || '30d';
  const submit = await submitStrategicPlanJobUseCase({
    organizationId: input.organizationId,
    requestedByUserId: founderId,
    planningHorizon,
    outputLocale: 'en',
  });

  return {
    triggered: true,
    deduped: submit.body.deduped === true,
    reasons,
    jobId: submit.body.job.id,
  };
}

