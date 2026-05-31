/**
 * @file workflow-phase.ts
 * @brief Value-delivery loop phases (Plan/Build/Check/Ship/Observe). Single source for PhaseKind and WorkflowStepKind.
 */

/** 五阶段：价值交付与合规主循环（JSON/DB 小写）。 */
export type PhaseKind = 'plan' | 'build' | 'check' | 'ship' | 'observe';

/** 与 PhaseKind 同一联合类型，避免两套命名漂移。 */
export type WorkflowStepKind = PhaseKind;

/**
 * 组合 phase + phase_detail 为策略/分配/治理覆盖的查找键。
 * phase_detail 允许空字符串；不 trim，由调用方保证一致性（空即 `phase:`）。
 */
export function workflowAssignmentKey(phase: PhaseKind, phaseDetail: string): string {
  return `${phase}:${phaseDetail}`;
}

/** 内容管线默认 phase_detail（开放扩展，非封闭枚举）。 */
export const CONTENT_PHASE_DETAIL = {
  planTopic: '',
  buildArticle: 'content.article',
  buildVisual: 'content.visual',
  shipFormatPlatforms: 'content.format_platforms',
} as const;

export function isContentVisualBuildStep(stepKind: PhaseKind, phaseDetail: string): boolean {
  return stepKind === 'build' && phaseDetail === CONTENT_PHASE_DETAIL.buildVisual;
}
