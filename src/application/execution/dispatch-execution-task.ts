import { createGovernanceEventUseCase } from '@/application/governance/create-governance-event';
import { runCharterReviewTaskUseCase } from '@/application/execution/run-charter-review-task';
import { runGovernanceReviewTaskUseCase } from '@/application/execution/run-governance-review-task';
import { triggerAutoRecruitmentOnAssigneeFailureUseCase } from '@/application/recruitment/trigger-auto-recruitment-on-assignee-failure';
import { classifyExecutionFailureCode } from '@/application/execution/failure-taxonomy';
import { GovernanceEventRepository } from '@/infrastructure/db/supabase/repositories/governance-event-repository';
import { OrchestrationGraphRepository } from '@/infrastructure/db/supabase/repositories/orchestration-graph-repository';
import { executeByTaskExecutor } from '@/application/execution/task-executors';

async function raiseDispatchGovernanceEvent(input: {
  organizationId: string;
  taskId: string;
  requestedByUserId?: string | null;
  reason: string;
  failureCode?: string;
  riskScore?: number;
}) {
  const repository = new GovernanceEventRepository();
  const riskScore = typeof input.riskScore === 'number' ? input.riskScore : 0.6;
  const requiresHumanAttention = riskScore >= 0.8;

  // Dedup: skip if an open/unresolved event already exists for this task
  try {
    const existing = await repository.listByOrganization(input.organizationId, 50);
    const hasOpenEvent = existing.some(
      (e) =>
        e.sourceId === input.taskId &&
        e.eventType === 'execution.dispatch_blocked' &&
        e.status !== 'resolved' &&
        e.status !== 'dismissed' &&
        e.status !== 'internal_resolved',
    );
    if (hasOpenEvent) return;
  } catch {
    // If dedup check fails, proceed to create anyway
  }

  await createGovernanceEventUseCase({
    organizationId: input.organizationId,
    sourceType: 'orchestration_graph',
    sourceId: input.taskId,
    severity: 'high',
    eventType: 'execution.dispatch_blocked',
    title: 'Execution task dispatch blocked',
    reason: input.reason,
    suggestedAction: 'Review task assignments, workflow linkage, and executor policy before retrying dispatch.',
    detailsJson: {
      taskId: input.taskId,
      riskScore,
      autoEscalationThreshold: 0.8,
      failureCode: input.failureCode ?? 'unknown',
      decisionCode: 'dispatch_blocked',
      decisionReason: input.reason,
      inputsDigest: JSON.stringify({
        taskId: input.taskId,
        failureCode: input.failureCode ?? 'unknown',
      }),
      policyVersion: 'v1',
    },
    requiresHumanAttention,
    createdByUserId: input.requestedByUserId ?? null,
    repository,
  });
}

/**
 * Auto-resolve any open dispatch_blocked governance events for a task
 * when dispatch succeeds.
 */
async function resolveDispatchGovernanceEvents(input: {
  organizationId: string;
  taskId: string;
}) {
  try {
    const repository = new GovernanceEventRepository();
    const events = await repository.listByOrganization(input.organizationId, 50);
    const openEvents = events.filter(
      (e) =>
        e.sourceId === input.taskId &&
        e.eventType === 'execution.dispatch_blocked' &&
        e.status !== 'resolved' &&
        e.status !== 'dismissed' &&
        e.status !== 'internal_resolved',
    );
    for (const event of openEvents) {
      await repository.resolveEvent({
        eventId: event.id,
        resolvedByUserId: 'system',
        status: 'internal_resolved',
        resolutionNote: 'Auto-resolved: task dispatch succeeded on retry.',
      });
    }
  } catch (error) {
    console.warn('[execution-dispatch] failed to auto-resolve governance events', {
      taskId: input.taskId,
      message: error instanceof Error ? error.message : String(error),
    });
  }
}

export async function dispatchOrchestrationTaskUseCase(input: {
  organizationId: string;
  requestedByUserId?: string;
  taskId: string;
  staleQueuedMs?: number;
  repository?: OrchestrationGraphRepository;
}) {
  const organizationId = input.organizationId.trim();
  const requestedByUserId = input.requestedByUserId?.trim() ?? '';
  const taskId = input.taskId.trim();

  if (!organizationId || !taskId) {
    throw new Error('Validation failed: organizationId and taskId are required');
  }

  console.info('[execution-dispatch] start', {
    organizationId,
    requestedByUserId: requestedByUserId || null,
    taskId,
  });

  const repository = input.repository ?? new OrchestrationGraphRepository();
  const graph = await repository.getLatestGraph(organizationId);
  if (!graph) {
    throw new Error('Orchestration graph not found');
  }

  const task = graph.tasks.find((item) => item.id === taskId);
  if (!task) {
    throw new Error('Orchestration task not found');
  }

  // Atomic claim: prevents two concurrent drains from dispatching the same task,
  // and also recovers tasks stuck in 'queued'/'running' past the stale lease window.
  const claimed = await repository.claimTaskForDispatch({
    taskId: task.id,
    staleQueuedMs: input.staleQueuedMs,
  });
  if (!claimed) {
    throw new Error(
      `Orchestration task is not dispatchable from status ${task.status} (not claimed)`,
    );
  }

  if (task.executorKind === 'charter_review') {
    console.info('[execution-dispatch] charter_review branch', { taskId, executorKind: task.executorKind });
    try {
      const result = await runCharterReviewTaskUseCase({
        organizationId,
        requestedByUserId,
        task,
        graphRepository: repository,
      });
      console.info('[execution-dispatch] charter_review done', {
        taskId,
        executorKind: task.executorKind,
        result,
      });
      return result;
    } catch (error) {
      console.error('[execution-dispatch] charter_review exception', {
        taskId,
        executorKind: task.executorKind,
        message: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  if (task.executorKind === 'governance_review') {
    console.info('[execution-dispatch] governance_review branch', {
      taskId,
      executorKind: task.executorKind,
    });
    try {
      const result = await runGovernanceReviewTaskUseCase({
        organizationId,
        task,
        repository,
      });
      console.info('[execution-dispatch] governance_review done', {
        taskId,
        executorKind: task.executorKind,
        result,
      });
      return result;
    } catch (error) {
      console.error('[execution-dispatch] governance_review exception', {
        taskId,
        executorKind: task.executorKind,
        message: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  try {
    console.info('[execution-dispatch] executor branch', {
      taskId,
      executorKind: task.executorKind,
    });
    return await executeByTaskExecutor({
      organizationId,
      requestedByUserId,
      task,
      repository,
    }).then(async (result) => {
      // Auto-resolve any prior dispatch_blocked governance events for this task
      await resolveDispatchGovernanceEvents({ organizationId, taskId: task.id });
      return result;
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const failureCode = classifyExecutionFailureCode(message);
    const reason = `"${task.title}" dispatch failed (${task.executorKind}): ${message}`;
    console.error('[execution-dispatch] dispatch failed', {
      taskId: task.id,
      executorKind: task.executorKind,
      failureCode,
      message,
    });
    // Release the claim so the task is eligible for retry on the next drain tick.
    try {
      await repository.updateTaskStatus({ taskId: task.id, status: 'failed' });
    } catch (releaseError) {
      console.warn('[execution-dispatch] failed to release task claim to failed state', {
        taskId: task.id,
        message: releaseError instanceof Error ? releaseError.message : String(releaseError),
      });
    }
    if (failureCode === 'assignment_missing') {
      try {
        await triggerAutoRecruitmentOnAssigneeFailureUseCase({
          organizationId,
          taskId: task.id,
          task,
          errorMessage: message,
          orchestrationGraphRepository: repository,
        });
      } catch (triggerError) {
        console.warn('[execution-dispatch] trigger auto recruitment failed', {
          taskId: task.id,
          message: triggerError instanceof Error ? triggerError.message : String(triggerError),
        });
      }
    } else {
      console.info('[execution-dispatch] skip auto recruitment for non-assignment failure', {
        taskId: task.id,
        failureCode,
      });
    }
    await raiseDispatchGovernanceEvent({
      organizationId,
      taskId: task.id,
      requestedByUserId,
      reason,
      failureCode,
      riskScore: 0.82,
    });
    throw error;
  }
}
