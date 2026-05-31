/**
 * @file run-internal-drain-tick.ts
 * @brief Single in-process tick: same use cases as POST internal drain routes (no HTTP, no worker secret).
 */

import { processAiHeadRemindersUseCase } from '@/application/ai-head/process-ai-head-reminders';
import { drainOrchestrationGraphJobsUseCase } from '@/application/execution/drain-orchestration-graph-jobs';
import { drainOrchestrationGraphTasksUseCase } from '@/application/execution/drain-orchestration-graph-tasks';
import { drainOrganizationMetricsJobsUseCase } from '@/application/metrics/drain-organization-metrics-jobs';
import { drainStrategicPlanJobsUseCase } from '@/application/planning/drain-strategic-plan-jobs';
import { drainTaskRunJobsUseCase } from '@/application/execution/drain-task-run-jobs';

function normalizeLimit(value: number): number {
  if (!Number.isFinite(value)) {
    return 5;
  }
  return Math.max(1, Math.min(20, Math.floor(value)));
}

export type InternalDrainTickStep =
  | 'processAiHeadReminders'
  | 'drainStrategicPlanJobs'
  | 'drainOrchestrationGraphJobs'
  | 'drainTaskRunJobs'
  | 'drainOrchestrationGraphTasks'
  | 'drainOrganizationMetricsJobs';

export type RunInternalDrainTickResult = {
  limit: number;
  errors: Array<{ step: InternalDrainTickStep; message: string }>;
};

function logStepError(step: InternalDrainTickStep, error: unknown): void {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[internal-drain-tick] ${step} failed: ${message}`);
}

/**
 * Runs one round of internal worker drains. Each step is isolated: failure does not skip subsequent steps.
 */
export async function runInternalDrainTick(limit = 5): Promise<RunInternalDrainTickResult> {
  const safeLimit = normalizeLimit(limit);
  const errors: RunInternalDrainTickResult['errors'] = [];

  try {
    await processAiHeadRemindersUseCase({ limit: safeLimit });
  } catch (error) {
    logStepError('processAiHeadReminders', error);
    errors.push({
      step: 'processAiHeadReminders',
      message: error instanceof Error ? error.message : String(error),
    });
  }

  try {
    await drainStrategicPlanJobsUseCase(safeLimit);
  } catch (error) {
    logStepError('drainStrategicPlanJobs', error);
    errors.push({
      step: 'drainStrategicPlanJobs',
      message: error instanceof Error ? error.message : String(error),
    });
  }

  try {
    await drainOrchestrationGraphJobsUseCase(safeLimit);
  } catch (error) {
    logStepError('drainOrchestrationGraphJobs', error);
    errors.push({
      step: 'drainOrchestrationGraphJobs',
      message: error instanceof Error ? error.message : String(error),
    });
  }

  try {
    await drainTaskRunJobsUseCase(safeLimit);
  } catch (error) {
    logStepError('drainTaskRunJobs', error);
    errors.push({
      step: 'drainTaskRunJobs',
      message: error instanceof Error ? error.message : String(error),
    });
  }

  try {
    await drainOrchestrationGraphTasksUseCase(safeLimit);
  } catch (error) {
    logStepError('drainOrchestrationGraphTasks', error);
    errors.push({
      step: 'drainOrchestrationGraphTasks',
      message: error instanceof Error ? error.message : String(error),
    });
  }

  try {
    await drainOrganizationMetricsJobsUseCase(safeLimit);
  } catch (error) {
    logStepError('drainOrganizationMetricsJobs', error);
    errors.push({
      step: 'drainOrganizationMetricsJobs',
      message: error instanceof Error ? error.message : String(error),
    });
  }

  return { limit: safeLimit, errors };
}
