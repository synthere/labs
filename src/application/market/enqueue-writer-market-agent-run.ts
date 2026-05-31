/**
 * @file enqueue-writer-market-agent-run.ts
 * @brief Enqueue pending market_agent_run for build/article step.
 */

import { buildMergedSystemPrompt } from '@/services/employee/employee-runtime';
import { randomUUID } from 'node:crypto';
import { resolveTaskStepActor } from '@/services/execution/task-step-actor';
import { MarketAgentRunRepository } from '@/infrastructure/db/supabase/repositories/market-agent-run-repository';
import { resolveMarketAgentOwnerUserIdForEmployee } from '@/application/market/resolve-market-agent-owner-user';
import type { WorkflowContentExecutionContext } from '@/types/workflow-execution';
import type { TopicCandidate } from '@/types/workflow';
import type { WorkflowConfig } from '@/types/workflow';
import { CONTENT_PHASE_DETAIL } from '@/types/workflow-phase';

export class MarketAgentEnqueueWriterError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MarketAgentEnqueueWriterError';
  }
}

export async function enqueueWriterMarketAgentRun(input: {
  executionTaskId: string;
  ctx: WorkflowContentExecutionContext;
  selectedTopic: TopicCandidate;
  workflowConfig: WorkflowConfig;
  repository?: MarketAgentRunRepository;
}): Promise<{ runId: string }> {
  const nervesTraceId = randomUUID();
  const nervesCreatedAt = new Date().toISOString();
  const writerActor = resolveTaskStepActor(
    input.ctx,
    'build',
    CONTENT_PHASE_DETAIL.buildArticle,
  );
  const writerEmployeeId = writerActor.employeeId;
  if (writerEmployeeId === '') {
    throw new MarketAgentEnqueueWriterError(
      'Missing capability-first writing assignment employee for writer step.',
    );
  }

  const ownerUserId = await resolveMarketAgentOwnerUserIdForEmployee(writerEmployeeId);
  if (!ownerUserId) {
    throw new MarketAgentEnqueueWriterError(
      'No market agent owner linked to writer employee; ensure staffing contract exists.',
    );
  }

  const { min, max } = input.workflowConfig.articleWordRange;
  const mergedPrompt = await buildMergedSystemPrompt({
    employeeId: writerEmployeeId,
    organizationId: input.ctx.organizationId,
    stepRoleLabel: writerActor.roleLabel,
    stepInstruction: `你是主笔AI，负责撰写${min}-${max}字的知识科普文章。文章风格通俗易懂，面向大众读者。`,
  });

  const userMessage = `请围绕以下选题撰写文章：\n标题：${input.selectedTopic.title}\n来源：${input.selectedTopic.source}\n热度分析：${input.selectedTopic.popularityAnalysis}`;
  const executionTaskId = input.executionTaskId.trim();
  if (!executionTaskId) {
    throw new MarketAgentEnqueueWriterError('executionTaskId is required');
  }

  const runRepository = input.repository ?? new MarketAgentRunRepository();
  const run = await runRepository.createPendingRun({
    ownerUserId,
    employeeId: writerEmployeeId,
    executionTaskId,
    stepKind: 'build',
    phaseDetail: CONTENT_PHASE_DETAIL.buildArticle,
    input: {
      executionTaskId,
      organizationId: input.ctx.organizationId,
      employeeId: writerEmployeeId,
      stepKind: 'build',
      phaseDetail: CONTENT_PHASE_DETAIL.buildArticle,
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
