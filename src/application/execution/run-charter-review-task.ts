import { createGovernanceEventUseCase } from '@/application/governance/create-governance-event';
import { OrchestrationGraphRepository } from '@/infrastructure/db/supabase/repositories/orchestration-graph-repository';
import { OrganizationCharterRepository } from '@/infrastructure/db/supabase/repositories/organization-charter-repository';
import type { OrchestrationTaskNode } from '@/types/orchestration-graph';

function readString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

export async function runCharterReviewTaskUseCase(input: {
  organizationId: string;
  requestedByUserId: string;
  task: OrchestrationTaskNode;
  graphRepository?: OrchestrationGraphRepository;
  charterRepository?: OrganizationCharterRepository;
}): Promise<{
  taskId: string;
  status: 'completed' | 'failed';
  alignment: 'aligned' | 'drifted';
}> {
  const graphRepository = input.graphRepository ?? new OrchestrationGraphRepository();
  const charterRepository = input.charterRepository ?? new OrganizationCharterRepository();

  const startAtMs = Date.now();
  console.info('[execution-charter-review] start', {
    organizationId: input.organizationId,
    requestedByUserId: input.requestedByUserId || null,
    taskId: input.task.id,
    strategicPlanId: readString(input.task.inputJson.strategicPlanId),
    charterVersionId: readString(input.task.inputJson.charterVersionId),
  });

  try {
    console.info('[execution-charter-review] before getCurrentCharter', {
      organizationId: input.organizationId,
      taskId: input.task.id,
    });
    const currentCharter = await charterRepository.getCurrentCharter(input.organizationId);
    console.info('[execution-charter-review] after getCurrentCharter', {
      organizationId: input.organizationId,
      taskId: input.task.id,
      elapsedMs: Date.now() - startAtMs,
      currentCharterVersionId: currentCharter?.currentVersion?.id ?? null,
    });

    console.info('[execution-charter-review] before getLatestStrategicPlan', {
      organizationId: input.organizationId,
      taskId: input.task.id,
    });
    const latestPlan = await charterRepository.getLatestStrategicPlan(input.organizationId);
    console.info('[execution-charter-review] after getLatestStrategicPlan', {
      organizationId: input.organizationId,
      taskId: input.task.id,
      elapsedMs: Date.now() - startAtMs,
      latestPlanId: latestPlan?.id ?? null,
      latestPlanCharterVersionId: latestPlan?.charterVersionId ?? null,
    });

    const taskPlanId = readString(input.task.inputJson.strategicPlanId);
    const taskCharterVersionId = readString(input.task.inputJson.charterVersionId);
    const currentCharterVersionId = currentCharter?.currentVersion?.id ?? null;
    const latestPlanId = latestPlan?.id ?? null;
    const latestPlanCharterVersionId = latestPlan?.charterVersionId ?? null;
    const aligned =
      Boolean(currentCharterVersionId) &&
      Boolean(latestPlanId) &&
      taskPlanId === latestPlanId &&
      taskCharterVersionId === currentCharterVersionId &&
      latestPlanCharterVersionId === currentCharterVersionId;

    console.info('[execution-charter-review] evaluation', {
      taskId: input.task.id,
      strategicPlanId: taskPlanId,
      charterVersionId: taskCharterVersionId,
      currentCharterVersionId,
      latestPlanId,
      latestPlanCharterVersionId,
      aligned,
    });

    if (!aligned) {
      const reason =
        'The orchestration graph is no longer aligned with the active charter and strategic plan. Regenerate the strategic plan or orchestration graph before continuing autonomous execution.';

      console.info('[execution-charter-review] before update drift governance event', {
        taskId: input.task.id,
      });
      await createGovernanceEventUseCase({
        organizationId: input.organizationId,
        sourceType: 'orchestration_graph',
        sourceId: input.task.id,
        severity: 'high',
        eventType: 'charter.plan_drift',
        title: 'Charter and orchestration graph drift detected',
        reason,
        suggestedAction:
          'Refresh the strategic plan and generate a new orchestration graph so autonomous execution reflects the active charter.',
        detailsJson: {
          taskId: input.task.id,
          taskPlanId,
          latestPlanId,
          taskCharterVersionId,
          currentCharterVersionId,
          latestPlanCharterVersionId,
        },
        createdByUserId: input.requestedByUserId,
      });
      console.info('[execution-charter-review] governance event created', { taskId: input.task.id });

      console.info('[execution-charter-review] before updateTaskStatus (drifted)', {
        taskId: input.task.id,
      });
      await graphRepository.updateTaskStatus({
        taskId: input.task.id,
        status: 'failed',
        outputJson: {
          alignment: 'drifted',
          taskPlanId,
          latestPlanId,
          taskCharterVersionId,
          currentCharterVersionId,
          checkedAt: new Date().toISOString(),
        },
      });
      console.info('[execution-charter-review] updateTaskStatus done', {
        taskId: input.task.id,
        status: 'failed',
        alignment: 'drifted',
        elapsedMs: Date.now() - startAtMs,
      });

      return { taskId: input.task.id, status: 'failed', alignment: 'drifted' };
    }

    console.info('[execution-charter-review] before updateTaskStatus (aligned)', { taskId: input.task.id });
    await graphRepository.updateTaskStatus({
      taskId: input.task.id,
      status: 'completed',
      outputJson: {
        alignment: 'aligned',
        checkedAt: new Date().toISOString(),
        latestPlanId,
        currentCharterVersionId,
      },
    });

    console.info('[execution-charter-review] updateTaskStatus done (aligned)', {
      taskId: input.task.id,
      elapsedMs: Date.now() - startAtMs,
    });
    return { taskId: input.task.id, status: 'completed', alignment: 'aligned' };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('[execution-charter-review] failed (exception)', {
      taskId: input.task.id,
      organizationId: input.organizationId,
      message,
      elapsedMs: Date.now() - startAtMs,
    });

    // 避免任务永远停留在 pending：异常也要回写 failed，便于后续按 cooldown 重试或阻断依赖链。
    try {
      await graphRepository.updateTaskStatus({
        taskId: input.task.id,
        status: 'failed',
        outputJson: {
          alignment: 'drifted',
          checkedAt: new Date().toISOString(),
          error: message,
        },
      });
      console.info('[execution-charter-review] updateTaskStatus done (exception)', {
        taskId: input.task.id,
        elapsedMs: Date.now() - startAtMs,
      });
    } catch (updateError) {
      console.error('[execution-charter-review] updateTaskStatus failed (exception path)', {
        taskId: input.task.id,
        message: updateError instanceof Error ? updateError.message : String(updateError),
      });
    }

    return { taskId: input.task.id, status: 'failed', alignment: 'drifted' };
  }
}
