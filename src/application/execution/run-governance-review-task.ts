import { listGovernanceEventsUseCase } from '@/application/governance/list-governance-events';
import { OrchestrationGraphRepository } from '@/infrastructure/db/supabase/repositories/orchestration-graph-repository';
import type { OrchestrationTaskNode } from '@/types/orchestration-graph';

export async function runGovernanceReviewTaskUseCase(input: {
  organizationId: string;
  task: OrchestrationTaskNode;
  repository?: OrchestrationGraphRepository;
}): Promise<{
  taskId: string;
  status: 'completed';
  openEventCount: number;
  blockingEventCount: number;
}> {
  const repository = input.repository ?? new OrchestrationGraphRepository();
  const events = await listGovernanceEventsUseCase({
    organizationId: input.organizationId,
    limit: 100,
  });

  const openEvents = events.filter((event) => event.status === 'open' || event.status === 'acknowledged');
  const blockingEvents = openEvents.filter(
    (event) => event.severity === 'high' || event.severity === 'critical',
  );

  await repository.updateTaskStatus({
    taskId: input.task.id,
    status: 'completed',
    outputJson: {
      watchedAt: new Date().toISOString(),
      openEventCount: openEvents.length,
      blockingEventCount: blockingEvents.length,
      latestEventTypes: openEvents.slice(0, 5).map((event) => event.eventType),
    },
  });

  return {
    taskId: input.task.id,
    status: 'completed',
    openEventCount: openEvents.length,
    blockingEventCount: blockingEvents.length,
  };
}
