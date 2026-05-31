import type {
  AssignmentDecision,
  AssignmentRole,
  WorkflowContentExecutionContext,
} from '@/types/workflow-execution';
import type { PhaseKind } from '@/types/workflow-phase';
import { CONTENT_PHASE_DETAIL, workflowAssignmentKey } from '@/types/workflow-phase';

export interface TaskStepActorResolution {
  employeeId: string;
  assignmentRole: AssignmentRole;
  roleLabel: string;
  decision?: AssignmentDecision;
  source: 'step_assignment' | 'role_assignment' | 'legacy_alias';
}

const DEFAULT_STEP_ROLE_LABELS: Record<string, string> = {
  [workflowAssignmentKey('plan', CONTENT_PHASE_DETAIL.planTopic)]: '策划AI',
  [workflowAssignmentKey('build', CONTENT_PHASE_DETAIL.buildArticle)]: '主笔AI',
  [workflowAssignmentKey('build', CONTENT_PHASE_DETAIL.buildVisual)]: '视觉AI',
  [workflowAssignmentKey('ship', CONTENT_PHASE_DETAIL.shipFormatPlatforms)]: '发布AI',
};

const LEGACY_CONTEXT_FIELD_BY_KEY: Record<string, keyof WorkflowContentExecutionContext> = {
  [workflowAssignmentKey('plan', CONTENT_PHASE_DETAIL.planTopic)]: 'plannerId',
  [workflowAssignmentKey('build', CONTENT_PHASE_DETAIL.buildArticle)]: 'writerId',
  [workflowAssignmentKey('build', CONTENT_PHASE_DETAIL.buildVisual)]: 'visualId',
  [workflowAssignmentKey('ship', CONTENT_PHASE_DETAIL.shipFormatPlatforms)]: 'publisherId',
};

const DEFAULT_FALLBACK_ROLES: AssignmentRole[] = ['owner', 'reviewer', 'guardian'];

function trimEmployeeId(value: string | null | undefined): string {
  return typeof value === 'string' ? value.trim() : '';
}

function trimDecisionEmployeeId(decision: AssignmentDecision | null | undefined): string {
  return trimEmployeeId(decision?.employeeId);
}

export function resolveTaskStepActor(
  ctx: WorkflowContentExecutionContext,
  phase: PhaseKind,
  phaseDetail: string,
): TaskStepActorResolution {
  const key = workflowAssignmentKey(phase, phaseDetail);
  const stepPolicy = ctx.stepPolicies?.[key];
  const stepRoleLabel =
    stepPolicy?.roleLabel?.trim() || DEFAULT_STEP_ROLE_LABELS[key] || `${phase}:${phaseDetail}`;
  const assignmentRole = stepPolicy?.assignmentRole ?? 'executor';
  const directDecision = ctx.assignments?.[key];
  const directEmployeeId = trimDecisionEmployeeId(directDecision);

  if (directEmployeeId !== '') {
    return {
      employeeId: directEmployeeId,
      assignmentRole,
      roleLabel: stepRoleLabel,
      decision: directDecision,
      source: 'step_assignment',
    };
  }

  const roleOrder = [assignmentRole, ...(stepPolicy?.fallbackRoles ?? DEFAULT_FALLBACK_ROLES)];
  const seen = new Set<AssignmentRole>();
  for (const role of roleOrder) {
    if (seen.has(role)) {
      continue;
    }
    seen.add(role);
    const roleDecision = ctx.roleAssignments?.[role];
    const roleEmployeeId = trimDecisionEmployeeId(roleDecision);
    if (roleEmployeeId !== '') {
      return {
        employeeId: roleEmployeeId,
        assignmentRole: role,
        roleLabel: stepRoleLabel,
        decision: roleDecision,
        source: 'role_assignment',
      };
    }
  }

  const legacyField = LEGACY_CONTEXT_FIELD_BY_KEY[key];
  if (legacyField) {
    const raw = ctx[legacyField];
    const legacyEmployeeId = trimEmployeeId(typeof raw === 'string' ? raw : undefined);
    if (legacyEmployeeId !== '') {
      return {
        employeeId: legacyEmployeeId,
        assignmentRole,
        roleLabel: stepRoleLabel,
        source: 'legacy_alias',
      };
    }
  }

  throw new Error(`Missing employee assignment for task step "${key}"`);
}
