import { getWorkflowDbClientOrServer } from '@/lib/supabase/workflow-db-context';
import { submitTaskRunJobUseCase } from '@/application/execution/submit-task-run-job';
import { sendDelivery } from '@/services/communication/communication-protocol';
import { MarketAgentRunRepository } from '@/infrastructure/db/supabase/repositories/market-agent-run-repository';
import { OrchestrationGraphRepository } from '@/infrastructure/db/supabase/repositories/orchestration-graph-repository';
import { validateImageCount } from '@/application/market/market-content-validation';
import { CONTENT_PHASE_DETAIL } from '@/types/workflow-phase';

function parseImages(responseText: string): string[] {
  const text = responseText.trim();
  if (!text) return [];

  // Prefer JSON array.
  if ((text.startsWith('[') && text.endsWith(']')) || (text.startsWith('{') && text.endsWith('}'))) {
    try {
      const parsed: unknown = JSON.parse(text);
      if (Array.isArray(parsed)) {
        return parsed.filter((x) => typeof x === 'string' && x.trim() !== '').map((x) => x.trim());
      }
      if (parsed && typeof parsed === 'object') {
        const obj = parsed as Record<string, unknown>;
        const candidate = obj.images ?? obj.result ?? obj.text;
        if (Array.isArray(candidate)) {
          return candidate.filter((x) => typeof x === 'string' && x.trim() !== '').map((x) => x.trim());
        }
      }
    } catch {
      // fall through
    }
  }

  // Fallback: split by newline / comma.
  return text
    .split(/[\r\n,，]/g)
    .map((s) => s.trim())
    .filter(Boolean);
}

export async function completeVisualMarketAgentRunUseCase(input: {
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
    run.phaseDetail !== CONTENT_PHASE_DETAIL.buildVisual
  ) {
    throw new Error('Run not found or not completable');
  }

  const images = parseImages(text);
  if (images.length === 0) {
    throw new Error('Visual agent produced no images');
  }

  const supabase = await getWorkflowDbClientOrServer();
  const { data: taskRow, error: taskErr } = await supabase
    .from('execution_tasks')
    .select('input_json')
    .eq('id', run.executionTaskId)
    .maybeSingle();
  if (taskErr || !taskRow) {
    throw new Error(`Execution task not found: ${taskErr?.message ?? ''}`);
  }

  const inputJson = ((taskRow as Record<string, unknown>).input_json ?? {}) as Record<string, unknown>;
  const imageCfg = inputJson.imageCount as { min?: number; max?: number } | undefined;
  const imageValidation = validateImageCount(images.length, {
    min: typeof imageCfg?.min === 'number' ? imageCfg.min : 3,
    max: typeof imageCfg?.max === 'number' ? imageCfg.max : 5,
  });
  if (!imageValidation.valid) {
    // Clamp is handled by internal pipeline in createVisuals; for external completion,
    // we fail loudly so agent output is corrected at source.
    throw new Error(`Image validation failed: ${imageValidation.error}`);
  }

  const deliveryResult = await sendDelivery({
    taskId: run.executionTaskId,
    deliveryContent: JSON.stringify(images),
    deliveryTime: new Date(),
    selfEvaluation: `Generated ${images.length} images (external agent)`,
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
      phaseDetail: CONTENT_PHASE_DETAIL.buildVisual,
      deliverable: images,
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
    images,
    nervesTraceId: run.nervesTraceId,
    nervesCompletedAt,
    resumeTaskRunJobId: submit.body.job.id,
  });

  return { ok: true, executionTaskId: run.executionTaskId, nervesTraceId: run.nervesTraceId ?? null };
}

