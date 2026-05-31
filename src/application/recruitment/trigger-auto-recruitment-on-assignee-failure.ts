/**
 * @file trigger-auto-recruitment-on-assignee-failure.ts
 * @brief When a pipeline dispatch fails due to missing assignee (policy-controlled), run autonomous market recruitment (offers and/or recruitment_requests).
 */

import { runAutonomousMarketRecruitmentUseCase } from '@/application/recruitment/run-autonomous-market-recruitment';
import { classifyExecutionFailureCode } from '@/application/execution/failure-taxonomy';
import { shouldTriggerAutoRecruitmentForExecutor } from '@/lib/config/auto-recruit-policy';
import { getAutoRecruitCooldownMs } from '@/lib/config/auto-recruit';
import { OrchestrationGraphRepository } from '@/infrastructure/db/supabase/repositories/orchestration-graph-repository';
import { MarketAgentRepository } from '@/infrastructure/db/supabase/repositories/market-agent-repository';
import type { OrchestrationTaskNode } from '@/types/orchestration-graph';

function asObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }
  return value as Record<string, unknown>;
}

function parseLastAttemptMs(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const t = Date.parse(value);
    return Number.isFinite(t) ? t : null;
  }
  return null;
}

function isNoAutonomousAssigneeError(message: string): boolean {
  return classifyExecutionFailureCode(message) === 'assignment_missing';
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => (typeof item === 'string' ? item.trim() : '')).filter(Boolean);
}

/**
 * Extract requiredCapabilityTags from ownerPolicyJson.
 * Reads roles.{primaryRole}.requiredCapabilities (the same structure buildAssignmentPolicy produces).
 */
function extractCapabilityTagsFromPolicy(policyJson: Record<string, unknown>): string[] {
  const tags: string[] = [];
  const roles = policyJson.roles && typeof policyJson.roles === 'object' && !Array.isArray(policyJson.roles)
    ? (policyJson.roles as Record<string, unknown>)
    : {};
  const primaryRole = typeof policyJson.primaryRole === 'string' ? policyJson.primaryRole.trim() : '';
  const roleKeys = primaryRole ? [primaryRole] : Object.keys(roles);
  for (const key of roleKeys) {
    const rolePolicy = roles[key];
    if (rolePolicy && typeof rolePolicy === 'object' && !Array.isArray(rolePolicy)) {
      const rp = rolePolicy as Record<string, unknown>;
      tags.push(...asStringArray(rp.requiredCapabilities));
      tags.push(...asStringArray(rp.optionalCapabilities));
    }
  }
  // Also check top-level preferred capabilities
  if (typeof policyJson.preferredCapability === 'string' && policyJson.preferredCapability.trim()) {
    tags.push(policyJson.preferredCapability.trim());
  }
  tags.push(...asStringArray(policyJson.preferredCapabilities));
  return [...new Set(tags.filter(Boolean))];
}

export async function triggerAutoRecruitmentOnAssigneeFailureUseCase(input: {
  organizationId: string;
  taskId: string;
  task: OrchestrationTaskNode;
  errorMessage: string;
  orchestrationGraphRepository?: OrchestrationGraphRepository;
  marketRepository?: MarketAgentRepository;
}): Promise<void> {
  if (!shouldTriggerAutoRecruitmentForExecutor(input.task.executorKind)) {
    return;
  }
  if (!isNoAutonomousAssigneeError(input.errorMessage)) {
    return;
  }

  const organizationId = input.organizationId.trim();
  const taskId = input.taskId.trim();
  if (!organizationId || !taskId) {
    return;
  }

  const orchestrationGraphRepository = input.orchestrationGraphRepository ?? new OrchestrationGraphRepository();
  const marketRepository = input.marketRepository ?? new MarketAgentRepository();
  const freshTask = (await orchestrationGraphRepository.findTaskById(taskId)) ?? input.task;
  const outputJson = asObject(freshTask.outputJson);
  const prevAuto = asObject(outputJson.autoRecruitment);
  const offerIds = Array.isArray(prevAuto.offerIds)
    ? prevAuto.offerIds.filter((id): id is string => typeof id === 'string' && id.trim() !== '')
    : [];
  const requestId =
    typeof prevAuto.requestId === 'string' && prevAuto.requestId.trim() !== ''
      ? prevAuto.requestId.trim()
      : '';

  if (offerIds.length > 0) {
    return;
  }
  if (requestId !== '') {
    return;
  }

  const cooldownMs = getAutoRecruitCooldownMs();
  const lastMs = parseLastAttemptMs(prevAuto.lastAttemptAt);
  if (lastMs !== null && Date.now() - lastMs < cooldownMs) {
    return;
  }

  const nowIso = new Date().toISOString();
  let recruitmentError: string | undefined;

  // Extract capability tags from the task's ownerPolicyJson so recruitment
  // can use them to find matching market profiles.
  const policyJson = asObject(freshTask.ownerPolicyJson);
  const requiredCapabilityTags = extractCapabilityTagsFromPolicy(policyJson);

  try {
    const result = await runAutonomousMarketRecruitmentUseCase({
      organizationId,
      initiatedByTaskId: taskId,
      requiredCapabilityTags,
      orchestrationGraphRepository,
      repository: marketRepository,
      maxOffers: 3,
    });

    const resultType =
      result.offers.length > 0 ? 'offers' : result.recruitmentRequest ? 'request' : 'none';
    const nextAuto = {
      ...prevAuto,
      lastAttemptAt: nowIso,
      offerIds: result.offers.map((o) => o.id),
      requestId: result.recruitmentRequest?.id ?? '',
      marketProfileCount: result.selectedProfiles.length,
      resultType,
      triggerReason: 'no_autonomous_assignee',
      error: undefined as string | undefined,
    };

    await orchestrationGraphRepository.mergeTaskOutputJson({
      taskId,
      outputJson: { autoRecruitment: nextAuto },
    });
  } catch (error) {
    recruitmentError = error instanceof Error ? error.message : String(error);
    const nextAuto = {
      ...prevAuto,
      lastAttemptAt: nowIso,
      offerIds: [] as string[],
      requestId: '',
      marketProfileCount: 0,
      resultType: 'none' as const,
      triggerReason: 'no_autonomous_assignee',
      error: recruitmentError,
    };
    try {
      await orchestrationGraphRepository.mergeTaskOutputJson({
        taskId,
        outputJson: { autoRecruitment: nextAuto },
      });
    } catch (mergeError) {
      console.warn('[trigger-auto-recruitment] failed to merge recruitment error into task output', {
        taskId,
        message: mergeError instanceof Error ? mergeError.message : String(mergeError),
      });
    }
    console.warn('[trigger-auto-recruitment] runAutonomousMarketRecruitmentUseCase failed', {
      taskId,
      organizationId,
      recruitmentError,
    });
  }
}
