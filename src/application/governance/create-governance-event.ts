import { GovernanceEventRepository } from '@/infrastructure/db/supabase/repositories/governance-event-repository';
import type { GovernanceEvent } from '@/types/governance-event';

export async function createGovernanceEventUseCase(input: {
  organizationId: string;
  sourceType: string;
  sourceId?: string | null;
  severity: GovernanceEvent['severity'];
  eventType: string;
  title: string;
  reason: string;
  suggestedAction?: string;
  detailsJson?: Record<string, unknown>;
  requiresHumanAttention?: boolean;
  createdByUserId?: string | null;
  repository?: GovernanceEventRepository;
}): Promise<GovernanceEvent> {
  const organizationId = input.organizationId.trim();
  if (!organizationId) {
    throw new Error('Validation failed: organizationId is required');
  }
  const requiresHumanAttention =
    typeof input.requiresHumanAttention === 'boolean'
      ? input.requiresHumanAttention
      : input.severity === 'high' || input.severity === 'critical';
  const governanceDecision = requiresHumanAttention ? 'escalate_to_founder' : 'resolve_internally';
  const detailsJson = input.detailsJson ?? {};
  const decisionCodeRaw = detailsJson.decisionCode;
  const decisionReasonRaw = detailsJson.decisionReason;
  const inputsDigestRaw = detailsJson.inputsDigest;
  const policyVersionRaw = detailsJson.policyVersion;
  const decisionCode =
    typeof decisionCodeRaw === 'string' && decisionCodeRaw.trim() !== ''
      ? decisionCodeRaw.trim()
      : 'governance_event_created';
  const decisionReason =
    typeof decisionReasonRaw === 'string' && decisionReasonRaw.trim() !== ''
      ? decisionReasonRaw.trim()
      : input.reason.trim();
  const inputsDigest =
    typeof inputsDigestRaw === 'string' && inputsDigestRaw.trim() !== ''
      ? inputsDigestRaw.trim()
      : JSON.stringify({
          sourceType: input.sourceType.trim() || 'system',
          sourceId: input.sourceId ?? null,
          eventType: input.eventType.trim(),
          severity: input.severity,
        });
  const policyVersion =
    typeof policyVersionRaw === 'string' && policyVersionRaw.trim() !== ''
      ? policyVersionRaw.trim()
      : 'v1';
  const repository = input.repository ?? new GovernanceEventRepository();
  return repository.createEvent({
    organizationId,
    sourceType: input.sourceType.trim() || 'system',
    sourceId: input.sourceId ?? null,
    severity: input.severity,
    eventType: input.eventType.trim(),
    title: input.title.trim(),
    reason: input.reason.trim(),
    suggestedAction: input.suggestedAction?.trim() ?? '',
    detailsJson: {
      ...detailsJson,
      decisionCode,
      decisionReason,
      inputsDigest,
      policyVersion,
      governanceDecision,
      decidedAt: new Date().toISOString(),
    },
    requiresHumanAttention,
    createdByUserId: input.createdByUserId ?? null,
  });
}
