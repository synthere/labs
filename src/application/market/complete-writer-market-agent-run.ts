import { getWorkflowDbClientOrServer } from '@/lib/supabase/workflow-db-context';
import { submitTaskRunJobUseCase } from '@/application/execution/submit-task-run-job';
import { sendDelivery } from '@/services/communication/communication-protocol';
import { MarketAgentRunRepository } from '@/infrastructure/db/supabase/repositories/market-agent-run-repository';
import { OrchestrationGraphRepository } from '@/infrastructure/db/supabase/repositories/orchestration-graph-repository';
import { validateWordCount } from '@/application/market/market-content-validation';
import { CONTENT_PHASE_DETAIL } from '@/types/workflow-phase';

export async function completeWriterMarketAgentRunUseCase(input: {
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
    run.stepKind !== 'build' ||
    run.phaseDetail !== CONTENT_PHASE_DETAIL.buildArticle
  ) {
    throw new Error('Run not found or not completable');
  }

  // Some agents may wrap the article as JSON; keep compatibility with plain text.
  let article = text;
  if ((text.startsWith('{') && text.endsWith('}')) || (text.startsWith('[') && text.endsWith(']'))) {
    try {
      const parsed: unknown = JSON.parse(text);
      if (parsed && typeof parsed === 'object') {
        const obj = parsed as Record<string, unknown>;
        const candidate = obj.text ?? obj.article ?? obj.content;
        if (typeof candidate === 'string' && candidate.trim() !== '') {
          article = candidate.trim();
        }
      }
    } catch {
      // Fall back to raw text.
    }
  }

  const supabase = await getWorkflowDbClientOrServer();
  const { data: taskRow, error: taskErr } = await supabase
    .from('execution_tasks')
    .select('orchestration_graph_id, input_json')
    .eq('id', run.executionTaskId)
    .maybeSingle();
  if (taskErr || !taskRow) {
    throw new Error(`Execution task not found: ${taskErr?.message ?? ''}`);
  }

  const inputJson = ((taskRow as Record<string, unknown>).input_json ?? {}) as Record<string, unknown>;
  const configuredRange = inputJson.articleWordRange as { min?: number; max?: number } | undefined;
  const articleWordRange = {
    min: typeof configuredRange?.min === 'number' ? configuredRange.min : 800,
    max: typeof configuredRange?.max === 'number' ? configuredRange.max : 1200,
  };
  const wordValidation = validateWordCount(article, articleWordRange);
  if (!wordValidation.valid) {
    throw new Error(`Article validation failed: ${wordValidation.error}`);
  }

  const deliveryResult = await sendDelivery({
    taskId: run.executionTaskId,
    deliveryContent: article,
    deliveryTime: new Date(),
    selfEvaluation: `Article written: ${wordValidation.count} words (external agent)`,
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
      phaseDetail: CONTENT_PHASE_DETAIL.buildArticle,
      deliverable: article,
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
    text: article,
    nervesTraceId: run.nervesTraceId,
    nervesCompletedAt,
    resumeTaskRunJobId: submit.body.job.id,
  });

  return { ok: true, executionTaskId: run.executionTaskId, nervesTraceId: run.nervesTraceId ?? null };
}

