import { drainOrchestrationGraphTasksUseCase } from '@/application/execution/drain-orchestration-graph-tasks';
import { drainTaskRunJobsUseCase } from '@/application/execution/drain-task-run-jobs';
import { drainStrategicPlanJobsUseCase } from '@/application/planning/drain-strategic-plan-jobs';
import { resolveGovernanceEventUseCase } from '@/application/governance/resolve-governance-event';
import { GovernanceEventRepository } from '@/infrastructure/db/supabase/repositories/governance-event-repository';
import { createInternalWorkerSupabaseClient } from '@/lib/supabase/integration-clients';
import { runWithWorkflowDbClientAsync } from '@/lib/supabase/workflow-db-context';
import { resolveCoordinatorForOrg } from '@/services/organization/role-management';
import { PLATFORM_SYSTEM_EMPLOYEE_ID } from '@/constants/platform-employees';
import type { GovernanceEvent } from '@/types/governance-event';

export interface ProcessAiHeadRemindersResult {
  ok: true;
  processed: number;
  resolvedEventIds: string[];
  drain: {
    strategicPlanJobs: unknown;
    taskRunJobs: unknown;
    orchestrationGraphTasks: unknown;
  };
}

function normalizeSafeLimit(value: unknown, fallback: number): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.max(1, Math.min(20, Math.floor(value)));
  }
  return fallback;
}

function isUnresolvedAiHeadReminder(event: GovernanceEvent): boolean {
  if (event.eventType !== 'ai_head.human_reminder') return false;
  if (event.status === 'resolved' || event.status === 'dismissed' || event.status === 'internal_resolved') {
    return false;
  }
  return true;
}

export async function processAiHeadRemindersUseCase(input: {
  organizationId?: string;
  limit?: unknown;
  cooldownMs?: number;
}): Promise<ProcessAiHeadRemindersResult> {
  const supabase = await createInternalWorkerSupabaseClient();
  return runWithWorkflowDbClientAsync(supabase, () => processAiHeadRemindersUseCaseScoped(input));
}

async function processAiHeadRemindersUseCaseScoped(input: {
  organizationId?: string;
  limit?: unknown;
  cooldownMs?: number;
}): Promise<ProcessAiHeadRemindersResult> {
  const limit = normalizeSafeLimit(input.limit, 5);
  const cooldownMs =
    typeof input.cooldownMs === 'number' && Number.isFinite(input.cooldownMs) && input.cooldownMs > 0
      ? input.cooldownMs
      : undefined;

  const repository = new GovernanceEventRepository();

  const fetched = input.organizationId
    ? // Fetch more than `limit` because we filter by `eventType` and unresolved status.
      await repository.listByOrganization(
        input.organizationId.trim(),
        Math.max(20, limit * 5),
      )
    : await repository.listAiHeadHumanReminders(Math.max(20, limit * 5));

  const now = Date.now();
  const eligible = fetched
    .filter(isUnresolvedAiHeadReminder)
    .filter((event) => {
      if (!cooldownMs) return true;
      const createdAt = new Date(event.createdAt).getTime();
      if (!Number.isFinite(createdAt)) return true;
      return now - createdAt >= cooldownMs;
    })
    .slice(0, limit);

  if (eligible.length === 0) {
    return {
      ok: true,
      processed: 0,
      resolvedEventIds: [],
      drain: {
        strategicPlanJobs: null,
        taskRunJobs: null,
        orchestrationGraphTasks: null,
      },
    };
  }

  const groupedByOrg = new Map<string, GovernanceEvent[]>();
  for (const event of eligible) {
    const orgId = event.organizationId;
    const list = groupedByOrg.get(orgId) ?? [];
    list.push(event);
    groupedByOrg.set(orgId, list);
  }

  // Drain once per batch (multiple reminders can arrive in a burst).
  const strategicPlanJobs = await drainStrategicPlanJobsUseCase(5);
  const taskRunJobs = await drainTaskRunJobsUseCase(5);
  const orchestrationGraphTasks = await drainOrchestrationGraphTasksUseCase(5);

  const resolvedEventIds: string[] = [];
  for (const [orgId, orgEvents] of groupedByOrg.entries()) {
    const aiHeadEmployeeId = (await resolveCoordinatorForOrg(orgId))?.id ?? PLATFORM_SYSTEM_EMPLOYEE_ID;
    for (const event of orgEvents) {
      try {
        await resolveGovernanceEventUseCase({
          eventId: event.id,
          resolvedByUserId: aiHeadEmployeeId,
          status: 'internal_resolved',
        });
        resolvedEventIds.push(event.id);
      } catch {
        // Don't fail the whole self-heal cycle on a single governance event resolution.
      }
    }
  }

  return {
    ok: true,
    processed: eligible.length,
    resolvedEventIds,
    drain: {
      strategicPlanJobs,
      taskRunJobs,
      orchestrationGraphTasks,
    },
  };
}

