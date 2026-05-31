import { generateOrchestrationGraphUseCase } from '@/application/execution/generate-orchestration-graph';
import { generateExecutionPlanUseCase } from '@/application/planning/generate-execution-plan';
import { OrchestrationGraphJobRepository } from '@/infrastructure/db/supabase/repositories/orchestration-graph-job-repository';
import { OrchestrationGraphRepository } from '@/infrastructure/db/supabase/repositories/orchestration-graph-repository';
import { ExecutionPlanRepository } from '@/infrastructure/db/supabase/repositories/execution-plan-repository';
import { OrganizationCharterRepository } from '@/infrastructure/db/supabase/repositories/organization-charter-repository';
import { createInternalWorkerSupabaseClient } from '@/lib/supabase/integration-clients';
import { runWithWorkflowDbClientAsync } from '@/lib/supabase/workflow-db-context';

export interface DrainOrchestrationGraphJobsResult {
  ok: true;
  processed: number;
  succeeded: number;
  failed: number;
  jobs: Array<{
    id: string;
    status: 'succeeded' | 'failed';
    error?: string;
  }>;
}

export async function drainOrchestrationGraphJobsUseCase(limit: number): Promise<DrainOrchestrationGraphJobsResult> {
  const supabase = await createInternalWorkerSupabaseClient();
  return runWithWorkflowDbClientAsync(supabase, async () => {
    const factory = async () => supabase;
    const jobRepository = new OrchestrationGraphJobRepository(factory);
    const charterRepository = new OrganizationCharterRepository(factory);
    const graphRepository = new OrchestrationGraphRepository(factory);
    const executionPlanRepository = new ExecutionPlanRepository(factory);
    const safeLimit = Number.isFinite(limit) ? Math.max(1, Math.min(20, Math.floor(limit))) : 5;
    let processed = 0;
    let succeeded = 0;
    let failed = 0;
    const jobs: DrainOrchestrationGraphJobsResult['jobs'] = [];

    for (let i = 0; i < safeLimit; i += 1) {
      const claimed = await jobRepository.claimNextQueuedJob();
      if (!claimed) {
        break;
      }
      processed += 1;

      try {
        const strategicPlan = await charterRepository.getLatestApprovedStrategicPlan(claimed.organizationId);
        if (!strategicPlan) {
          const msg = 'No approved strategic plan for organization';
          await jobRepository.markFailed(claimed.id, msg);
          failed += 1;
          jobs.push({ id: claimed.id, status: 'failed', error: msg });
          console.error('[orchestration-graph-job] failed', { jobId: claimed.id, organizationId: claimed.organizationId, error: msg });
          continue;
        }

        const planningTrace = await generateExecutionPlanUseCase({
          organizationId: claimed.organizationId,
          strategicPlan,
        });
        const { revision } = await executionPlanRepository.upsertPlanWithRevision({
          organizationId: claimed.organizationId,
          strategicPlanId: strategicPlan.id,
          planningTrace,
        });
        const graphSnapshot = await generateOrchestrationGraphUseCase({
          organizationId: claimed.organizationId,
          generatedByEmployeeId: strategicPlan.generatedByEmployeeId ?? null,
          sourceExecutionPlanRevisionId: revision.id,
          planningTrace,
          charterRepository,
          graphRepository,
        });
        await executionPlanRepository.attachCompiledGraph(revision.id, graphSnapshot.graph.id);

        await jobRepository.markSucceeded(claimed.id, graphSnapshot.graph.id);
        succeeded += 1;
        jobs.push({ id: claimed.id, status: 'succeeded' });
        console.info('[orchestration-graph-job] succeeded', {
          jobId: claimed.id,
          organizationId: claimed.organizationId,
          generatedGraphId: graphSnapshot.graph.id,
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        await jobRepository.markFailed(claimed.id, message);
        failed += 1;
        jobs.push({ id: claimed.id, status: 'failed', error: message });
        console.error('[orchestration-graph-job] failed', {
          jobId: claimed.id,
          organizationId: claimed.organizationId,
          error: message,
        });
      }
    }

    return { ok: true, processed, succeeded, failed, jobs };
  });
}
