/**
 * @file enqueue-planner-market-agent-run.ts
 * @brief Create pending market_agent_run for plan/topic step.
 */

import { buildMergedSystemPrompt } from '@/services/employee/employee-runtime';
import { randomUUID } from 'node:crypto';
import { resolveTaskStepActor } from '@/services/execution/task-step-actor';
import { MarketAgentRunRepository } from '@/infrastructure/db/supabase/repositories/market-agent-run-repository';
import { resolveMarketAgentOwnerUserIdForEmployee } from '@/application/market/resolve-market-agent-owner-user';
import type { WorkflowContentExecutionContext } from '@/types/workflow-execution';
import { CONTENT_PHASE_DETAIL } from '@/types/workflow-phase';

export class MarketAgentEnqueueError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MarketAgentEnqueueError';
  }
}

export async function enqueuePlannerMarketAgentRun(input: {
  executionTaskId: string;
  ctx: WorkflowContentExecutionContext;
  repository?: MarketAgentRunRepository;
}): Promise<{ runId: string }> {
  const nervesTraceId = randomUUID();
  const nervesCreatedAt = new Date().toISOString();
  const plannerActor = resolveTaskStepActor(
    input.ctx,
    'plan',
    CONTENT_PHASE_DETAIL.planTopic,
  );
  const plannerEmployeeId = plannerActor.employeeId;
  if (plannerEmployeeId === '') {
    throw new MarketAgentEnqueueError(
      'Missing capability-first topic assignment employee for planner step.',
    );
  }
  const ownerUserId = await resolveMarketAgentOwnerUserIdForEmployee(plannerEmployeeId);
  if (!ownerUserId) {
    throw new MarketAgentEnqueueError(
      'No market agent owner linked to planner employee; ensure staffing contract exists.',
    );
  }

  const mergedPrompt = await buildMergedSystemPrompt({
    employeeId: plannerEmployeeId,
    organizationId: input.ctx.organizationId,
    stepRoleLabel: plannerActor.roleLabel,
    stepInstruction:
      '你是策划AI，负责从科技新闻中选取热门话题。请返回1-3个候选选题，每个包含title、source、popularityAnalysis字段的JSON数组。',
  });

  const userMessage = '请为本周的AI知识科普图文选题。';
  const executionTaskId = input.executionTaskId.trim();
  if (!executionTaskId) {
    throw new MarketAgentEnqueueError('executionTaskId is required');
  }

  const runRepository = input.repository ?? new MarketAgentRunRepository();
  const run = await runRepository.createPendingRun({
    ownerUserId,
    employeeId: plannerEmployeeId,
    executionTaskId,
    stepKind: 'plan',
    phaseDetail: CONTENT_PHASE_DETAIL.planTopic,
    input: {
      executionTaskId,
      organizationId: input.ctx.organizationId,
      employeeId: plannerEmployeeId,
      stepKind: 'plan',
      phaseDetail: CONTENT_PHASE_DETAIL.planTopic,
      mergedPrompt,
      userMessage,
      nervesContractVersion: 'v1',
      nervesTraceId,
      nervesCorrelationId: executionTaskId,
      nervesCreatedAt,
    },
  });

  return { runId: run.id };
}
