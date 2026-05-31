/**
 * @file workflow-execution.ts
 * @brief Execution context for content workflow (org employees + optional governance overrides).
 */

import type { PhaseKind, WorkflowStepKind } from '@/types/workflow-phase';
import { workflowAssignmentKey } from '@/types/workflow-phase';

export type { PhaseKind, WorkflowStepKind };
export { workflowAssignmentKey, CONTENT_PHASE_DETAIL } from '@/types/workflow-phase';

/**
 * 治理覆盖：按 phase → phase_detail → 优先雇员 id。
 * phase_detail 允许空字符串（如 plan 下默认选题子步）。
 */
export type WorkflowGovernanceOverrides = Partial<
  Record<PhaseKind, Partial<Record<string, string>>>
>;

function pickGovernanceEmployeeId(
  overrides: WorkflowGovernanceOverrides | undefined,
  phase: PhaseKind,
  phaseDetail: string,
): string | undefined {
  const sub = overrides?.[phase];
  if (!sub) {
    return undefined;
  }
  const v = sub[phaseDetail];
  const trimmed = typeof v === 'string' ? v.trim() : '';
  return trimmed !== '' ? trimmed : undefined;
}

export function getGovernanceOverrideEmployeeId(
  overrides: WorkflowGovernanceOverrides | undefined,
  phase: PhaseKind,
  phaseDetail: string,
): string | undefined {
  return pickGovernanceEmployeeId(overrides, phase, phaseDetail);
}

export interface TaskRequirement {
  requiredCapabilities: string[];
  optionalCapabilities?: string[];
  preferredEmployeeIds?: string[];
  qualityTier?: 'standard' | 'high' | 'critical';
  budgetCap?: number;
  deadline?: string;
}

export type AssignmentRole = 'owner' | 'executor' | 'reviewer' | 'guardian';

export interface AssignmentRolePolicy {
  assignmentRole?: AssignmentRole;
  fallbackRoles?: AssignmentRole[];
  requiredCapabilities?: string[];
  optionalCapabilities?: string[];
  preferredEmployeeIds?: string[];
  preferredCapability?: string;
  preferredCapabilities?: string[];
  qualityTier?: 'standard' | 'high' | 'critical';
  budgetCap?: number;
  deadline?: string;
  roleLabel?: string;
}

export interface AssignmentPolicyDocument {
  primaryRole?: AssignmentRole;
  fallbackRoleOrder?: AssignmentRole[];
  roles?: Partial<Record<AssignmentRole, AssignmentRolePolicy>>;
  preferredCapability?: string;
  preferredCapabilities?: string[];
  preferredEmployeeIds?: string[];
}

export interface AssignmentCandidateScore {
  employeeId: string;
  score: number;
  matchedCapabilities: string[];
  missingCapabilities: string[];
}

export interface AssignmentDecision {
  employeeId: string | null;
  reason: string;
  score: number;
  matchedCapabilities: string[];
  consideredCandidates: AssignmentCandidateScore[];
}

export interface CoalitionContext {
  ownerId: string | null;
  reviewerId: string | null;
  executorIds: string[];
  decisions: Record<string, AssignmentDecision>;
}

/** 按 workflowAssignmentKey(phase, phaseDetail) 索引。 */
export type WorkflowStepAssignmentPolicies = Record<string, AssignmentRolePolicy>;

export interface WorkflowContentExecutionContext {
  executionTaskId?: string;
  organizationId: string;
  valueStreamKey: string;
  systemInitiatorId: string;
  /** 兼容旧字段：等价于 plan + 空 phase_detail 的主执行人 */
  plannerId: string;
  writerId: string;
  visualId: string;
  publisherId: string;
  coordinatorId: string | null;
  guardianEmployeeId: string | null;
  explorerId: string | null;
  stewardId: string | null;
  mentorId: string | null;
  /** capability-first 分配结果，键为 workflowAssignmentKey(phase, phaseDetail) */
  assignments?: Record<string, AssignmentDecision>;
  stepPolicies?: WorkflowStepAssignmentPolicies;
  roleAssignments?: Partial<Record<AssignmentRole, AssignmentDecision>>;
  coalition?: CoalitionContext;
}
