/**
 * @file enqueue-visual-market-agent-run.ts
 * @brief Enqueue pending market_agent_run for build/visual step.
 */

import { buildMergedSystemPrompt } from '@/services/employee/employee-runtime';
import { randomUUID } from 'node:crypto';
import { resolveTaskStepActor } from '@/services/execution/task-step-actor';
import { MarketAgentRunRepository } from '@/infrastructure/db/supabase/repositories/market-agent-run-repository';
import { resolveMarketAgentOwnerUserIdForEmployee } from '@/application/market/resolve-market-agent-owner-user';
import type { WorkflowContentExecutionContext } from '@/types/workflow-execution';
import type { TopicCandidate, WorkflowConfig } from '@/types/workflow';
import { CONTENT_PHASE_DETAIL } from '@/types/workflow-phase';

export class MarketAgentEnqueueVisualError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MarketAgentEnqueueVisualError';
  }
}

export async function enqueueVisualMarketAgentRun(input: {
  executionTaskId: string;
  ctx: WorkflowContentExecutionContext;
  selectedTopic: TopicCandidate;
  workflowConfig: WorkflowConfig;
  visualRepeatCount: number;
  repository?: MarketAgentRunRepository;
}): Promise<{ runId: string }> {
  const nervesTraceId = randomUUID();
  const nervesCreatedAt = new Date().toISOString();
  const visualActor = resolveTaskStepActor(
    input.ctx,
    'build',
    CONTENT_PHASE_DETAIL.buildVisual,
  );
  const visualEmployeeId = visualActor.employeeId;
  if (visualEmployeeId === '') {
    throw new MarketAgentEnqueueVisualError(
      'Missing capability-first visual assignment employee for visual step.',
    );
  }

  const ownerUserId = await resolveMarketAgentOwnerUserIdForEmployee(visualEmployeeId);
  if (!ownerUserId) {
    throw new MarketAgentEnqueueVisualError(
      'No market agent owner linked to visual employee; ensure staffing contract exists.',
    );
  }

  const mergedPrompt = await buildMergedSystemPrompt({
    employeeId: visualEmployeeId,
    organizationId: input.ctx.organizationId,
    stepRoleLabel: visualActor.roleLabel,
    stepInstruction:
      '你是视觉AI，负责为文章生成配图。请按平台要求输出可访问的图像 URL 列表或单张 URL。',
  });

  const userMessage = `为文章"${input.selectedTopic.title}"生成配图：信息图表或场景插画风格。请生成恰好${input.visualRepeatCount}张可访问的图像 URL。`;
  const executionTaskId = input.executionTaskId.trim();
  if (!executionTaskId) {
    throw new MarketAgentEnqueueVisualError('executionTaskId is required');
  }

  const runRepository = input.repository ?? new MarketAgentRunRepository();
  const run = await runRepository.createPendingRun({
    ownerUserId,
    employeeId: visualEmployeeId,
    executionTaskId,
    stepKind: 'build',
    phaseDetail: CONTENT_PHASE_DETAIL.buildVisual,
    input: {
      executionTaskId,
      organizationId: input.ctx.organizationId,
      employeeId: visualEmployeeId,
      stepKind: 'build',
      phaseDetail: CONTENT_PHASE_DETAIL.buildVisual,
      mergedPrompt,
      userMessage,
      visualRepeatCount: input.visualRepeatCount,
      nervesContractVersion: 'v1',
      nervesTraceId,
      nervesCorrelationId: executionTaskId,
      nervesCreatedAt,
    },
  });

  return { runId: run.id };
}
