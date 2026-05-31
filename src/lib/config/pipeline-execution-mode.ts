/**
 * @file pipeline-execution-mode.ts
 * @brief Opt-in async execution (task_run_jobs) for pipeline executors and tool-creation stages.
 *
 * - NEXORA_PIPELINE_ASYNC_EXECUTOR_KINDS: comma list; when set, listed kinds use async path in artifact-style pipelines.
 * - NEXORA_TOOL_CREATION_ASYNC_STAGES: comma list subset of design|build|verify|release; async for tool_creation_pipeline when stage matches.
 */
import type { OrchestrationTaskExecutorKind } from '@/types/orchestration-graph';

function parseCommaSet(raw: string | undefined): Set<string> {
  if (typeof raw !== 'string' || raw.trim() === '') {
    return new Set();
  }
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  );
}

/** When executor kind is listed, artifact pipeline runs like content_pipeline_run (assignee required + task_run_jobs). */
export function shouldRunPipelineExecutorAsync(executorKind: OrchestrationTaskExecutorKind): boolean {
  const env =
    typeof process !== 'undefined' ? process.env.NEXORA_PIPELINE_ASYNC_EXECUTOR_KINDS : undefined;
  return parseCommaSet(env).has(executorKind);
}

const TOOL_CREATION_STAGES = new Set(['design', 'build', 'verify', 'release']);

/**
 * For tool_creation_pipeline: design is always sync; other stages async only if listed in env.
 */
export function isToolCreationPipelineStageAsync(pipelineStage: string): boolean {
  const stage = pipelineStage.trim().toLowerCase();
  if (stage === 'design' || !TOOL_CREATION_STAGES.has(stage)) {
    return false;
  }
  const env =
    typeof process !== 'undefined' ? process.env.NEXORA_TOOL_CREATION_ASYNC_STAGES : undefined;
  return parseCommaSet(env).has(stage);
}
