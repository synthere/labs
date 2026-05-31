import {
  findEmployeesByCapabilityTag,
  routeTaskByRequirement,
  resolveCoordinatorForOrg,
  resolveExplorerForOrg,
  resolveGuardianForOrg,
  resolveMentorForOrg,
  resolveStewardForOrg,
} from '@/services/organization/role-management';
import { parseAssignmentPolicyDocument } from '@/domain/execution/execution-plan-schema';
import type { OrchestrationTaskNode } from '@/types/orchestration-graph';
import type {
  AssignmentRole,
  AssignmentRolePolicy,
} from '@/types/workflow-execution';

type ResolvedTaskAssignee = {
  assigneeId: string;
  selectionReason: string;
  decisionContext?: Record<string, unknown>;
  assignmentRole: AssignmentRole;
  strategy:
    | 'assignment_policy_capability'
    | 'assignment_policy_capability_score'
    | 'assignment_policy_requirement'
    | 'task_assignment_cache'
    | 'task_assignment_score'
    | 'org_coordinator'
    | 'org_guardian'
    | 'org_explorer'
    | 'org_steward'
    | 'org_mentor';
};

function pickFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value.trim());
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return null;
}

function enforceDispatchPolicyBudgetAndRisk(input: {
  task: OrchestrationTaskNode;
  policy: ReturnType<typeof parseAssignmentPolicyDocument>;
}): void {
  const rolePolicies = Object.values(input.policy.roles ?? {});
  const budgetCaps = rolePolicies
    .map((role) => pickFiniteNumber(role?.budgetCap))
    .filter((value): value is number => value !== null);
  const minBudgetCap = budgetCaps.length > 0 ? Math.min(...budgetCaps) : null;
  const estimatedCost =
    pickFiniteNumber(input.task.inputJson.estimatedCostCredits) ??
    pickFiniteNumber(input.task.inputJson.estimatedCost);
  if (minBudgetCap !== null && estimatedCost !== null && estimatedCost > minBudgetCap) {
    throw new Error(
      `policy_blocked: estimated task cost ${estimatedCost} exceeds budget cap ${minBudgetCap}`,
    );
  }

  const rawRiskThreshold =
    pickFiniteNumber(input.task.ownerPolicyJson.riskThreshold) ??
    pickFiniteNumber(input.task.ownerPolicyJson.maxRiskScore);
  const riskThreshold = rawRiskThreshold ?? 0.85;
  const riskScore =
    pickFiniteNumber(input.task.inputJson.riskScore) ??
    pickFiniteNumber(input.task.inputJson.estimatedRiskScore);
  if (riskScore !== null && riskScore > riskThreshold) {
    throw new Error(
      `policy_blocked: task risk score ${riskScore} exceeds risk threshold ${riskThreshold}`,
    );
  }
}

function pickTrimmedString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

function pickCapabilityList(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const list = value
    .map((item) => pickTrimmedString(item))
    .filter((item): item is string => Boolean(item));
  return [...new Set(list)];
}

function preferredCapabilityMeta(input: {
  role: AssignmentRole;
  capability: string;
}) {
  return {
    selectionReason: `Resolved dynamically from assignment policy capability "${input.capability}" for role "${input.role}".`,
    decisionContext: {
      role: input.role,
      preferredCapability: input.capability,
    },
    strategy: 'assignment_policy_capability' as const,
    assignmentRole: input.role,
  };
}

function scoreAssignmentCandidate(input: {
  capabilityScore?: number;
  reliabilityScore?: number;
  costScore?: number;
}): number {
  const capabilityScore = Number.isFinite(input.capabilityScore) ? Number(input.capabilityScore) : 0;
  const reliabilityScore = Number.isFinite(input.reliabilityScore) ? Number(input.reliabilityScore) : 0;
  const costScore = Number.isFinite(input.costScore) ? Number(input.costScore) : 0;
  return capabilityScore * 0.55 + reliabilityScore * 0.35 - costScore * 0.2;
}

async function resolveCapabilityAssignee(
  organizationId: string,
  capability: string,
): Promise<string | null> {
  switch (capability) {
    case 'coordination':
      return (await resolveCoordinatorForOrg(organizationId))?.id ?? null;
    case 'ethics':
    case 'strategy':
      return (await resolveGuardianForOrg(organizationId))?.id ?? null;
    case 'exploration':
      return (await resolveExplorerForOrg(organizationId))?.id ?? null;
    case 'stewardship':
      return (await resolveStewardForOrg(organizationId))?.id ?? null;
    case 'mentoring':
      return (await resolveMentorForOrg(organizationId))?.id ?? null;
    default:
      return (await findEmployeesByCapabilityTag(organizationId, capability))[0]?.id ?? null;
  }
}

async function resolveAssignmentRolePolicy(input: {
  organizationId: string;
  role: AssignmentRole;
  policy?: AssignmentRolePolicy;
}): Promise<ResolvedTaskAssignee | null> {
  const policy = input.policy;
  if (!policy) {
    return null;
  }

  const preferredCapability = pickTrimmedString(policy.preferredCapability);
  if (preferredCapability) {
    const assigneeId = await resolveCapabilityAssignee(
      input.organizationId,
      preferredCapability,
    );
    if (assigneeId) {
      return {
        assigneeId,
        ...preferredCapabilityMeta({
          role: input.role,
          capability: preferredCapability,
        }),
      };
    }
  }

  const preferredCapabilities = pickCapabilityList(policy.preferredCapabilities);
  if (preferredCapabilities.length > 0) {
    let bestCandidate: { assigneeId: string; capability: string; score: number } | null =
      null;
    for (const capability of preferredCapabilities) {
      const assigneeId = await resolveCapabilityAssignee(
        input.organizationId,
        capability,
      );
      if (!assigneeId) {
        continue;
      }
      const priorityBoost =
        (preferredCapabilities.length - preferredCapabilities.indexOf(capability)) *
        0.01;
      const score = 1 + priorityBoost;
      if (!bestCandidate || score > bestCandidate.score) {
        bestCandidate = { assigneeId, capability, score };
      }
    }

    if (bestCandidate) {
      return {
        assigneeId: bestCandidate.assigneeId,
        selectionReason: `Resolved from assignment policy capability list for role "${input.role}".`,
        decisionContext: {
          role: input.role,
          preferredCapabilities,
          selectedCapability: bestCandidate.capability,
          selectionScore: bestCandidate.score,
        },
        strategy: 'assignment_policy_capability_score',
        assignmentRole: input.role,
      };
    }
  }

  const requiredCapabilities = pickCapabilityList(policy.requiredCapabilities);
  const optionalCapabilities = pickCapabilityList(policy.optionalCapabilities);
  const preferredEmployeeIds = pickCapabilityList(policy.preferredEmployeeIds);
  if (
    requiredCapabilities.length > 0 ||
    optionalCapabilities.length > 0 ||
    preferredEmployeeIds.length > 0
  ) {
    const decision = await routeTaskByRequirement(input.organizationId, {
      requiredCapabilities:
        requiredCapabilities.length > 0 ? requiredCapabilities : optionalCapabilities,
      optionalCapabilities,
      preferredEmployeeIds,
      ...(policy.qualityTier ? { qualityTier: policy.qualityTier } : {}),
      ...(typeof policy.budgetCap === 'number' ? { budgetCap: policy.budgetCap } : {}),
      ...(policy.deadline ? { deadline: policy.deadline } : {}),
    });
    if (decision.employeeId) {
      return {
        assigneeId: decision.employeeId,
        selectionReason:
          decision.reason ||
          `Resolved via assignment policy requirement for role "${input.role}".`,
        decisionContext: {
          role: input.role,
          score: decision.score,
          matchedCapabilities: decision.matchedCapabilities,
          consideredCandidates: decision.consideredCandidates,
        },
        strategy: 'assignment_policy_requirement',
        assignmentRole: input.role,
      };
    }
  }

  return null;
}

export async function resolveOrchestrationTaskAssigneeUseCase(input: {
  organizationId: string;
  task: OrchestrationTaskNode;
}): Promise<ResolvedTaskAssignee | null> {
  const organizationId = input.organizationId.trim();
  if (!organizationId) {
    throw new Error('organizationId is required');
  }

  const task = input.task;
  const policy = parseAssignmentPolicyDocument(task.ownerPolicyJson ?? {});
  enforceDispatchPolicyBudgetAndRisk({ task, policy });
  const roleOrder: AssignmentRole[] = [
    policy.primaryRole ?? 'executor',
    ...(policy.fallbackRoleOrder ?? []),
    'executor',
    'owner',
    'reviewer',
    'guardian',
  ].filter((role, index, list) => list.indexOf(role) === index) as AssignmentRole[];

  for (const role of roleOrder) {
    const resolved = await resolveAssignmentRolePolicy({
      organizationId,
      role,
      policy: policy.roles?.[role],
    });
    if (resolved) {
      return resolved;
    }
  }

  const assignmentCandidates = [...task.assignments].filter(
    (assignment) => assignment.assigneeType === 'ai_employee' && assignment.assigneeId,
  );
  const hasScoringSignals = assignmentCandidates.some(
    (assignment) =>
      assignment.capabilityScore > 0 || assignment.reliabilityScore > 0 || assignment.costScore > 0,
  );
  const cachedScoredAssignment = hasScoringSignals
    ? assignmentCandidates
    .map((assignment) => ({
      assignment,
      score: scoreAssignmentCandidate({
        capabilityScore: assignment.capabilityScore,
        reliabilityScore: assignment.reliabilityScore,
        costScore: assignment.costScore,
      }),
    }))
    .sort((a, b) => b.score - a.score)[0]
    : null;
  if (cachedScoredAssignment?.assignment.assigneeId) {
    return {
      assigneeId: cachedScoredAssignment.assignment.assigneeId,
      selectionReason:
        cachedScoredAssignment.assignment.selectionReason ||
        'Reused highest-scored historical assignment candidate.',
      decisionContext: {
        assignmentId: cachedScoredAssignment.assignment.id,
        capabilityScore: cachedScoredAssignment.assignment.capabilityScore,
        reliabilityScore: cachedScoredAssignment.assignment.reliabilityScore,
        costScore: cachedScoredAssignment.assignment.costScore,
        score: cachedScoredAssignment.score,
      },
      strategy: 'task_assignment_score',
      assignmentRole: 'executor',
    };
  }

  const cachedAssignment = [...task.assignments]
    .reverse()
    .find((assignment) => assignment.assigneeType === 'ai_employee' && assignment.assigneeId);
  if (cachedAssignment?.assigneeId) {
    return {
      assigneeId: cachedAssignment.assigneeId,
      selectionReason:
        cachedAssignment.selectionReason || 'Using the latest cached execution task assignment.',
      decisionContext: { assignmentId: cachedAssignment.id },
      strategy: 'task_assignment_cache',
      assignmentRole: 'executor',
    };
  }

  const coordinatorId = (await resolveCoordinatorForOrg(organizationId))?.id ?? null;
  if (coordinatorId) {
    return {
      assigneeId: coordinatorId,
      selectionReason: 'Fell back to the organization coordinator for autonomous dispatch.',
      decisionContext: { fallback: 'coordinator' },
      strategy: 'org_coordinator',
      assignmentRole: 'owner',
    };
  }

  return null;
}

export type { ResolvedTaskAssignee };
