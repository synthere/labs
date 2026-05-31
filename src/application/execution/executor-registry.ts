import type { OrchestrationGraphRepository } from '@/infrastructure/db/supabase/repositories/orchestration-graph-repository';
import type { OrchestrationTaskExecutorKind, OrchestrationTaskNode } from '@/types/orchestration-graph';

export interface OrchestrationTaskExecutorContext {
  organizationId: string;
  requestedByUserId: string;
  task: OrchestrationTaskNode;
  repository: OrchestrationGraphRepository;
}

export type OrchestrationTaskExecutorResult = Record<string, unknown>;

export type RegisteredOrchestrationTaskExecutor = (
  context: OrchestrationTaskExecutorContext,
) => Promise<OrchestrationTaskExecutorResult>;

export type OrchestrationExecutorRegistry = Partial<
  Record<OrchestrationTaskExecutorKind, RegisteredOrchestrationTaskExecutor>
>;

export function createOrchestrationExecutorRegistry(
  executors: OrchestrationExecutorRegistry,
): OrchestrationExecutorRegistry {
  return executors;
}

export function resolveOrchestrationTaskExecutor(
  registry: OrchestrationExecutorRegistry,
  executorKind: OrchestrationTaskExecutorKind,
): RegisteredOrchestrationTaskExecutor {
  const executor = registry[executorKind];
  if (!executor) {
    throw new Error(`Unsupported executor kind for dispatch: ${executorKind}`);
  }
  return executor;
}
