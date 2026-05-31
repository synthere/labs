/**
 * @file auto-recruit-policy.ts
 * @brief Which executor kinds may trigger autonomous market recruitment on assignee failure.
 *
 * Override with env NEXORA_AUTO_RECRUIT_EXECUTOR_KINDS (comma-separated executor_kind values).
 */
import type { OrchestrationTaskExecutorKind } from '@/types/orchestration-graph';

const DEFAULT_AUTO_RECRUIT_EXECUTOR_KINDS: OrchestrationTaskExecutorKind[] = [
  'content_pipeline_run',
  'research_pipeline',
  'analysis_pipeline',
  'staffing_pipeline',
  'tool_creation_pipeline',
];

/**
 * Returns true if dispatch failure for this executor may trigger autonomous recruitment
 * (subject to error type and cooldown in trigger use case).
 */
export function shouldTriggerAutoRecruitmentForExecutor(executorKind: string): boolean {
  const raw =
    typeof process !== 'undefined' ? process.env.NEXORA_AUTO_RECRUIT_EXECUTOR_KINDS : undefined;
  if (typeof raw === 'string' && raw.trim() !== '') {
    const allowed = new Set(
      raw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    );
    return allowed.has(executorKind);
  }
  return (DEFAULT_AUTO_RECRUIT_EXECUTOR_KINDS as string[]).includes(executorKind);
}
