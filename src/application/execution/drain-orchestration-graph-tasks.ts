import { dispatchOrchestrationTaskUseCase } from '@/application/execution/dispatch-execution-task';
import { classifyExecutionFailureCode, type ExecutionFailureCode } from '@/application/execution/failure-taxonomy';
import { OrchestrationGraphRepository } from '@/infrastructure/db/supabase/repositories/orchestration-graph-repository';
import { createInternalWorkerSupabaseClient } from '@/lib/supabase/integration-clients';
import { runWithWorkflowDbClientAsync } from '@/lib/supabase/workflow-db-context';
import { PLATFORM_SYSTEM_EMPLOYEE_ID } from '@/constants/platform-employees';
import type { OrchestrationTaskNode } from '@/types/orchestration-graph';

/** Tasks stuck in 'queued' or 'running' longer than this are considered abandoned and eligible for retry. */
const DEFAULT_STALE_QUEUED_MS = 15 * 60_000;

export interface DrainOrchestrationGraphTasksResult {
  ok: true;
  processed: number;
  dispatched: number;
  failed: number;
  tasks: Array<{
    taskId: string;
    orchestrationGraphId: string;
    status: 'dispatched' | 'failed';
    failureCode?: ExecutionFailureCode;
    error?: string;
  }>;
}

function parseIsoOrNumber(value: unknown): number | null {
  if (typeof value === 'string') {
    const t = Date.parse(value);
    return Number.isFinite(t) ? t : null;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  return null;
}

function getTaskLastAttemptAtMs(task: OrchestrationTaskNode): number | null {
  const outputJson = (task as unknown as { outputJson?: Record<string, unknown> }).outputJson ?? {};
  const syncedAt = parseIsoOrNumber(outputJson.syncedAt);
  const queuedAt = parseIsoOrNumber(outputJson.queuedAt);
  if (syncedAt !== null) return syncedAt;
  if (queuedAt !== null) return queuedAt;
  // Fallback: if executor-specific timestamps are absent, use task.updatedAt.
  const updatedAt = parseIsoOrNumber(task.updatedAt);
  return updatedAt;
}

function isTaskStaleInQueuedOrRunning(input: {
  task: OrchestrationTaskNode;
  nowMs: number;
  staleQueuedMs: number;
}): boolean {
  if (input.task.status !== 'queued' && input.task.status !== 'running') {
    return false;
  }
  const updatedAtMs = parseIsoOrNumber(input.task.updatedAt);
  if (updatedAtMs === null) return false;
  return input.nowMs - updatedAtMs >= input.staleQueuedMs;
}

type TaskDispatchEvaluation = {
  ready: boolean;
  isDispatchableStatus: boolean;
  dependenciesSatisfied: boolean;
  missingDependencyIds: string[];
  cooldownSatisfied?: boolean;
  lastAttemptAtMs: number | null;
};

function evaluateTaskReadyForDispatch(input: {
  task: OrchestrationTaskNode;
  completedTaskIds: Set<string>;
  nowMs: number;
  failedTaskCooldownMs: number;
  staleQueuedMs: number;
}): TaskDispatchEvaluation {
  const { task, completedTaskIds, nowMs, failedTaskCooldownMs, staleQueuedMs } = input;

  const isStaleQueued = isTaskStaleInQueuedOrRunning({ task, nowMs, staleQueuedMs });
  const isDispatchableStatus =
    task.status === 'pending' || task.status === 'failed' || isStaleQueued;
  const missingDependencyIds = task.dependencies.filter((dependencyId) => !completedTaskIds.has(dependencyId));
  const dependenciesSatisfied = missingDependencyIds.length === 0;

  if (!isDispatchableStatus || !dependenciesSatisfied) {
    return {
      ready: false,
      isDispatchableStatus,
      dependenciesSatisfied,
      missingDependencyIds,
      cooldownSatisfied: false,
      lastAttemptAtMs: getTaskLastAttemptAtMs(task),
    };
  }

  if (task.status === 'pending') {
    return {
      ready: true,
      isDispatchableStatus,
      dependenciesSatisfied,
      missingDependencyIds,
      cooldownSatisfied: true,
      lastAttemptAtMs: getTaskLastAttemptAtMs(task),
    };
  }

  if (isStaleQueued) {
    // No additional cooldown for stale queued/running — staleness itself is the cooldown.
    return {
      ready: true,
      isDispatchableStatus,
      dependenciesSatisfied,
      missingDependencyIds,
      cooldownSatisfied: true,
      lastAttemptAtMs: getTaskLastAttemptAtMs(task),
    };
  }

  // failed => check cooldown
  const lastAttemptAtMs = getTaskLastAttemptAtMs(task);
  const cooldownSatisfied = lastAttemptAtMs === null ? true : nowMs - lastAttemptAtMs >= failedTaskCooldownMs;
  return {
    ready: cooldownSatisfied,
    isDispatchableStatus,
    dependenciesSatisfied,
    missingDependencyIds,
    cooldownSatisfied,
    lastAttemptAtMs,
  };
}

function isTaskReadyForDispatch(input: {
  task: OrchestrationTaskNode;
  completedTaskIds: Set<string>;
  nowMs: number;
  failedTaskCooldownMs: number;
  staleQueuedMs: number;
}): boolean {
  return evaluateTaskReadyForDispatch(input).ready;
}

export async function drainOrchestrationGraphTasksUseCase(
  limit: number,
  input?: {
    failedTaskCooldownMs?: number;
    staleQueuedMs?: number;
  },
): Promise<DrainOrchestrationGraphTasksResult> {
  const supabase = await createInternalWorkerSupabaseClient();

  return await runWithWorkflowDbClientAsync(supabase, async () => {
    const repository = new OrchestrationGraphRepository(async () => supabase);
    const safeLimit = Number.isFinite(limit) ? Math.max(1, Math.min(20, Math.floor(limit))) : 5;
    const failedTaskCooldownMs =
      typeof input?.failedTaskCooldownMs === 'number' && Number.isFinite(input.failedTaskCooldownMs)
        ? Math.max(0, input.failedTaskCooldownMs)
        : 60_000;
    const staleQueuedMs =
      typeof input?.staleQueuedMs === 'number' && Number.isFinite(input.staleQueuedMs)
        ? Math.max(0, input.staleQueuedMs)
        : DEFAULT_STALE_QUEUED_MS;
    const graphIds = await repository.listActiveGraphIds(safeLimit * 3);
    console.info('[orchestration-graph-drain] tick start', {
      limit: safeLimit,
      failedTaskCooldownMs,
      staleQueuedMs,
      activeGraphIdsCount: graphIds.length,
      activeGraphIds: graphIds.slice(0, 10),
    });

    const tasks: DrainOrchestrationGraphTasksResult['tasks'] = [];
    let dispatched = 0;
    let failed = 0;
    const nowMs = Date.now();

    for (const graphId of graphIds) {
      if (tasks.length >= safeLimit) {
        break;
      }

      const snapshot = await repository.getGraphById(graphId);
      if (!snapshot) {
        continue;
      }

      const completedTaskIds = new Set(
        snapshot.tasks.filter((task) => task.status === 'completed').map((task) => task.id),
      );
      const readyTasks = snapshot.tasks.filter((task) =>
        isTaskReadyForDispatch({
          task,
          completedTaskIds,
          nowMs,
          failedTaskCooldownMs,
          staleQueuedMs,
        }),
      );

      console.info('[orchestration-graph-drain] graph snapshot', {
        orchestrationGraphId: snapshot.graph.id,
        organizationId: snapshot.graph.organizationId,
        totalTasks: snapshot.tasks.length,
        completedTasks: completedTaskIds.size,
        readyTasksCount: readyTasks.length,
      });

      // Per-task debug: print pending/failed plus stale queued/running to reduce noise.
      for (const task of snapshot.tasks) {
        const isStaleInFlight = isTaskStaleInQueuedOrRunning({ task, nowMs, staleQueuedMs });
        if (task.status !== 'pending' && task.status !== 'failed' && !isStaleInFlight) continue;
        const evaluation = evaluateTaskReadyForDispatch({
          task,
          completedTaskIds,
          nowMs,
          failedTaskCooldownMs,
          staleQueuedMs,
        });
        console.info('[orchestration-graph-drain] task dispatch evaluation', {
          orchestrationGraphId: snapshot.graph.id,
          taskKey: task.taskKey,
          taskId: task.id,
          executorKind: task.executorKind,
          taskStatus: task.status,
          ready: evaluation.ready,
          isDispatchableStatus: evaluation.isDispatchableStatus,
          dependenciesSatisfied: evaluation.dependenciesSatisfied,
          missingDependencyIds: evaluation.missingDependencyIds,
          lastAttemptAtMs: evaluation.lastAttemptAtMs,
          cooldownSatisfied: evaluation.cooldownSatisfied,
        });
      }

      for (const task of readyTasks) {
        if (tasks.length >= safeLimit) {
          break;
        }

        try {
          console.info('[orchestration-graph-drain] dispatch task', {
            orchestrationGraphId: snapshot.graph.id,
            taskKey: task.taskKey,
            taskId: task.id,
            executorKind: task.executorKind,
          });
          const result = await dispatchOrchestrationTaskUseCase({
            organizationId: snapshot.graph.organizationId,
            requestedByUserId: PLATFORM_SYSTEM_EMPLOYEE_ID,
            taskId: task.id,
            staleQueuedMs,
            repository,
          });
          console.info('[orchestration-graph-drain] dispatch task done', {
            orchestrationGraphId: snapshot.graph.id,
            taskKey: task.taskKey,
            taskId: task.id,
            executorKind: task.executorKind,
            result,
          });
            const taskResult = result as unknown as { status?: 'completed' | 'failed' } | undefined;
            const isFailed = taskResult?.status === 'failed';
            if (isFailed) {
              failed += 1;
              tasks.push({
                taskId: task.id,
                orchestrationGraphId: snapshot.graph.id,
                status: 'failed',
                failureCode: 'unknown',
              });
            } else {
              dispatched += 1;
              tasks.push({ taskId: task.id, orchestrationGraphId: snapshot.graph.id, status: 'dispatched' });
            }
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          const failureCode = classifyExecutionFailureCode(message);
          failed += 1;
          tasks.push({
            taskId: task.id,
            orchestrationGraphId: snapshot.graph.id,
            status: 'failed',
            failureCode,
            error: message,
          });
        }
      }
    }

    return {
      ok: true,
      processed: tasks.length,
      dispatched,
      failed,
      tasks,
    };
  });
}
