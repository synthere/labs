import { getWorkflowDbClientOrServer } from '@/lib/supabase/workflow-db-context';
import { submitTaskRunJobUseCase } from '@/application/execution/submit-task-run-job';
import { sendDelivery } from '@/services/communication/communication-protocol';
import { MarketAgentRunRepository } from '@/infrastructure/db/supabase/repositories/market-agent-run-repository';
import { OrchestrationGraphRepository } from '@/infrastructure/db/supabase/repositories/orchestration-graph-repository';
import type { TopicCandidate } from '@/types/workflow';
import { validateTopicCount } from '@/application/market/market-content-validation';
import { CONTENT_PHASE_DETAIL } from '@/types/workflow-phase';

export async function completePlannerMarketAgentRunUseCase(input: {
  runId: string;
  ownerUserId: string;
  responseText: string;
  runRepository?: MarketAgentRunRepository;
}): Promise<{ ok: true; executionTaskId: string; nervesTraceId: string | null }> {
  const nervesCompletedAt = new Date().toISOString();
  const text = input.responseText.trim();
  if (!text) {
    throw new Error('responseText is required');
  }

  const repo = input.runRepository ?? new MarketAgentRunRepository();
  const run = await repo.findByIdForOwner(input.runId, input.ownerUserId);
  if (
    !run ||
    run.status !== 'pending' ||
    run.stepKind !== 'plan' ||
    run.phaseDetail !== CONTENT_PHASE_DETAIL.planTopic
  ) {
    throw new Error('Run not found or not completable');
  }

  let topics: TopicCandidate[];
  try {
    topics = JSON.parse(text) as TopicCandidate[];
  } catch {
    topics = [
      {
        title: text.slice(0, 100),
        source: 'AI Generated',
        popularityAnalysis: 'Auto-generated topic',
      },
    ];
  }

  const validation = validateTopicCount(topics.length);
  if (!validation.valid) {
    topics = topics.slice(0, 3);
    if (topics.length === 0) {
      throw new Error('Planner produced no valid topics');
    }
  }

  const supabase = await getWorkflowDbClientOrServer();
  const rows = topics.map((t) => ({
    execution_task_id: run.executionTaskId,
    title: t.title,
    source: t.source,
    popularity_analysis: t.popularityAnalysis,
  }));

  const { error: insertError } = await supabase.from('topic_candidates').insert(rows);
  if (insertError) {
    throw new Error(`Failed to store topic candidates: ${insertError.message}`);
  }

  const deliveryResult = await sendDelivery({
    taskId: run.executionTaskId,
    deliveryContent: JSON.stringify(topics),
    deliveryTime: new Date(),
    selfEvaluation: 'Topic candidates generated (external agent)',
    revisionRound: 1,
  });
  if (!deliveryResult.success) {
    throw new Error(deliveryResult.error ?? 'Delivery failed');
  }

  const graphRepository = new OrchestrationGraphRepository();
  await graphRepository.updateTaskStatus({
    taskId: run.executionTaskId,
    status: 'completed',
    outputJson: {
      marketRunId: run.id,
      phaseDetail: CONTENT_PHASE_DETAIL.planTopic,
      deliverable: topics,
      nervesTraceId: run.nervesTraceId ?? null,
      completedAt: new Date().toISOString(),
    },
  });

  const submit = await submitTaskRunJobUseCase({
    executionTaskId: run.executionTaskId,
    requestedByUserId: input.ownerUserId,
  });

  if (!submit.ok) {
    throw new Error(submit.body.error ?? 'Failed to queue task resume job');
  }

  await repo.markCompleted(input.runId, input.ownerUserId, {
    text,
    nervesTraceId: run.nervesTraceId,
    nervesCompletedAt,
    resumeTaskRunJobId: submit.body.job.id,
  });

  return { ok: true, executionTaskId: run.executionTaskId, nervesTraceId: run.nervesTraceId ?? null };
}
