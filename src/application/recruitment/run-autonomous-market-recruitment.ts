import {
  MarketAgentRepository,
  sanitizeMarketAgentProfile,
} from '@/infrastructure/db/supabase/repositories/market-agent-repository';
import { OrchestrationGraphRepository } from '@/infrastructure/db/supabase/repositories/orchestration-graph-repository';
import type { MarketAgentProfile } from '@/types/market';
import type { RecruitmentOffer, RecruitmentRequest, SanitizedMarketAgentProfile } from '@/types/market';

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter(Boolean);
}

function inferCapabilityTagsFromOwnerPolicy(policy: Record<string, unknown>): string[] {
  const tags: string[] = [];

  // 1. Top-level preferred capabilities (legacy / explicit)
  if (typeof policy.preferredCapability === 'string' && policy.preferredCapability.trim()) {
    tags.push(policy.preferredCapability.trim());
  }
  tags.push(...asStringArray(policy.preferredCapabilities));

  // 2. Extract from roles.{primaryRole}.requiredCapabilities
  //    buildAssignmentPolicy sets roles like { executor: { requiredCapabilities: ['writing'] } }
  //    The primaryRole tells us which role the task needs filled.
  const roles = policy.roles && typeof policy.roles === 'object' && !Array.isArray(policy.roles)
    ? (policy.roles as Record<string, unknown>)
    : {};
  const primaryRole = typeof policy.primaryRole === 'string' ? policy.primaryRole.trim() : '';
  const roleKeys = primaryRole ? [primaryRole] : Object.keys(roles);
  for (const key of roleKeys) {
    const rolePolicy = roles[key];
    if (rolePolicy && typeof rolePolicy === 'object' && !Array.isArray(rolePolicy)) {
      const rp = rolePolicy as Record<string, unknown>;
      tags.push(...asStringArray(rp.requiredCapabilities));
      tags.push(...asStringArray(rp.optionalCapabilities));
    }
  }

  return [...new Set(tags.filter(Boolean))];
}

type StaffingPlanItem = {
  requiredCapabilityTags?: string[];
  maxOffers?: number;
  proposedCompensation?: number;
  maxExpectedCompensation?: number;
  minReputationScore?: number;
  staffingReason?: string;
  priority?: 'high' | 'medium' | 'low';
};

function computeRecruitmentCandidateScore(input: {
  profile: MarketAgentProfile;
  requiredCapabilityTags: string[];
  maxExpectedCompensation?: number;
}): number {
  const required = input.requiredCapabilityTags.map((tag) => tag.trim().toLowerCase()).filter(Boolean);
  const capabilitySet = new Set(input.profile.capabilityTags.map((tag) => tag.trim().toLowerCase()));
  const matchedRequiredCount = required.filter((tag) => capabilitySet.has(tag)).length;
  const capabilityCoverage =
    required.length > 0 ? matchedRequiredCount / required.length : 1;
  const reputationScore = Math.max(0, Math.min(100, input.profile.reputationScore)) / 100;
  const budgetBaseline =
    typeof input.maxExpectedCompensation === 'number' && Number.isFinite(input.maxExpectedCompensation)
      ? Math.max(1, input.maxExpectedCompensation)
      : Math.max(1, input.profile.expectedCompensation);
  const normalizedCompensation = Math.min(input.profile.expectedCompensation / budgetBaseline, 2);
  const costScore = 1 - Math.min(normalizedCompensation, 1);
  return capabilityCoverage * 0.55 + reputationScore * 0.3 + costScore * 0.15;
}

export async function runAutonomousMarketRecruitmentUseCase(input: {
  organizationId: string;
  requiredCapabilityTags?: string[];
  minReputationScore?: number;
  maxExpectedCompensation?: number;
  proposedCompensation?: number;
  maxOffers?: number;
  staffingReason?: string;
  initiatedByEmployeeId?: string | null;
  initiatedByTaskId?: string | null;
  proactiveCapacityHint?: string | null;
  staffingPlan?: StaffingPlanItem[];
  repository?: MarketAgentRepository;
  orchestrationGraphRepository?: Pick<OrchestrationGraphRepository, 'findTaskById'>;
}): Promise<{
  selectedProfiles: SanitizedMarketAgentProfile[];
  offers: RecruitmentOffer[];
  selectedProfile: SanitizedMarketAgentProfile | null;
  offer: RecruitmentOffer | null;
  recruitmentRequest: RecruitmentRequest | null;
  staffingPlanResults?: Array<{
    index: number;
    priority: 'high' | 'medium' | 'low';
    selectedProfiles: SanitizedMarketAgentProfile[];
    offers: RecruitmentOffer[];
    recruitmentRequest: RecruitmentRequest | null;
  }>;
}> {
  const staffingPlan = Array.isArray(input.staffingPlan) ? input.staffingPlan : [];
  if (staffingPlan.length > 0) {
    const repository = input.repository ?? new MarketAgentRepository();
    const staffingPlanResults: Array<{
      index: number;
      priority: 'high' | 'medium' | 'low';
      selectedProfiles: SanitizedMarketAgentProfile[];
      offers: RecruitmentOffer[];
      recruitmentRequest: RecruitmentRequest | null;
    }> = [];
    for (const [index, item] of staffingPlan.entries()) {
      const result = await runAutonomousMarketRecruitmentUseCase({
        organizationId: input.organizationId,
        requiredCapabilityTags: item.requiredCapabilityTags ?? input.requiredCapabilityTags,
        minReputationScore:
          typeof item.minReputationScore === 'number' ? item.minReputationScore : input.minReputationScore,
        maxExpectedCompensation:
          typeof item.maxExpectedCompensation === 'number'
            ? item.maxExpectedCompensation
            : input.maxExpectedCompensation,
        proposedCompensation:
          typeof item.proposedCompensation === 'number' ? item.proposedCompensation : input.proposedCompensation,
        maxOffers: typeof item.maxOffers === 'number' ? item.maxOffers : input.maxOffers,
        staffingReason: item.staffingReason ?? input.staffingReason,
        initiatedByEmployeeId: input.initiatedByEmployeeId,
        initiatedByTaskId: input.initiatedByTaskId,
        proactiveCapacityHint: input.proactiveCapacityHint,
        repository,
        orchestrationGraphRepository: input.orchestrationGraphRepository,
      });

      staffingPlanResults.push({
        index,
        priority: item.priority ?? 'medium',
        selectedProfiles: result.selectedProfiles,
        offers: result.offers,
        recruitmentRequest: result.recruitmentRequest,
      });
    }

    const firstNonEmpty = staffingPlanResults.find((item) => item.offers.length > 0);
    const firstRequest = staffingPlanResults.find((item) => item.recruitmentRequest);
    return {
      selectedProfiles: firstNonEmpty?.selectedProfiles ?? [],
      offers: firstNonEmpty?.offers ?? [],
      selectedProfile: firstNonEmpty?.selectedProfiles[0] ?? null,
      offer: firstNonEmpty?.offers[0] ?? null,
      recruitmentRequest: firstRequest?.recruitmentRequest ?? null,
      staffingPlanResults,
    };
  }

  const organizationId = input.organizationId.trim();
  if (!organizationId) {
    throw new Error('Validation failed: organizationId is required');
  }
  const maxOffers = Number.isFinite(input.maxOffers)
    ? Math.max(1, Math.min(10, Math.floor(input.maxOffers as number)))
    : 1;
  let requiredCapabilityTags = input.requiredCapabilityTags?.filter(Boolean) ?? [];
  let staffingReason = input.staffingReason?.trim() ?? '';
  if (!staffingReason && typeof input.proactiveCapacityHint === 'string' && input.proactiveCapacityHint.trim()) {
    staffingReason = `Proactive capacity planning: ${input.proactiveCapacityHint.trim()}`;
  }

  if (requiredCapabilityTags.length === 0 && input.initiatedByTaskId?.trim()) {
    const orchestrationGraphRepository = input.orchestrationGraphRepository ?? new OrchestrationGraphRepository();
    const task = await orchestrationGraphRepository.findTaskById(input.initiatedByTaskId.trim());
    const policy = (task?.ownerPolicyJson ?? {}) as Record<string, unknown>;
    const inferredCapabilities = inferCapabilityTagsFromOwnerPolicy(policy);
    if (inferredCapabilities.length > 0) {
      requiredCapabilityTags = inferredCapabilities;
    }
    if (!staffingReason && task?.title) {
      staffingReason = `Autonomous staffing requested by execution task "${task.title}".`;
    }
  }

  const repository = input.repository ?? new MarketAgentRepository();

  const profiles = await repository.listActiveMarketProfiles({
    requiredCapabilityTags,
    minReputationScore: input.minReputationScore,
    maxExpectedCompensation: input.maxExpectedCompensation,
  });

  if (profiles.length === 0) {
    const normalizedStaffingReason =
      staffingReason || 'Autonomous staffing request generated from organization execution needs.';
    const taskId = input.initiatedByTaskId?.trim() ?? '';
    let recruitmentRequest: RecruitmentRequest | null = null;
    if (taskId) {
      recruitmentRequest = await repository.findOpenRecruitmentRequestByTaskId(taskId);
    }
    if (!recruitmentRequest) {
      try {
        recruitmentRequest = await repository.createRecruitmentRequest({
          organizationId,
          initiatedByEmployeeId: input.initiatedByEmployeeId ?? null,
          initiatedByTaskId: input.initiatedByTaskId ?? null,
          staffingReason: normalizedStaffingReason,
          capabilityRequirements: requiredCapabilityTags,
          expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
          payloadJson: {
            autonomyMode: 'organization_driven',
            source: 'autonomous_recruiter',
            emptyMarket: true,
          },
        });
      } catch (createError) {
        if (taskId) {
          recruitmentRequest = await repository.findOpenRecruitmentRequestByTaskId(taskId);
        }
        if (!recruitmentRequest) {
          throw createError instanceof Error ? createError : new Error(String(createError));
        }
      }
    }
    return {
      selectedProfiles: [],
      offers: [],
      selectedProfile: null,
      offer: null,
      recruitmentRequest,
    };
  }

  const rankedProfiles = [...profiles]
    .map((profile) => ({
      profile,
      score: computeRecruitmentCandidateScore({
        profile,
        requiredCapabilityTags,
        maxExpectedCompensation: input.maxExpectedCompensation,
      }),
    }))
    .sort((a, b) => b.score - a.score);
  const selectedProfilesRaw = rankedProfiles.slice(0, maxOffers).map((row) => row.profile);
  const selectedProfiles = selectedProfilesRaw.map((profile) => sanitizeMarketAgentProfile(profile));
  const offers: RecruitmentOffer[] = [];
  const normalizedStaffingReason =
    staffingReason || 'Autonomous staffing request generated from organization execution needs.';

  for (const [index, selected] of selectedProfilesRaw.entries()) {
    const offer = await repository.createRecruitmentOffer({
      organizationId,
      marketAgentProfileId: selected.id,
      initiatedByEmployeeId: input.initiatedByEmployeeId ?? null,
      initiatedByTaskId: input.initiatedByTaskId ?? null,
      staffingReason: normalizedStaffingReason,
      capabilityRequirements: requiredCapabilityTags,
      proposedCompensation:
        typeof input.proposedCompensation === 'number' && Number.isFinite(input.proposedCompensation)
          ? input.proposedCompensation
          : selected.expectedCompensation,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      offerPayloadJson: {
        autonomyMode: 'organization_driven',
        selectedBy: 'autonomous_recruiter',
        selectionRank: index + 1,
        selectionBasis: {
          reputationScore: selected.reputationScore,
          capabilityTags: selected.capabilityTags,
          recruitmentScore:
            rankedProfiles.find((row) => row.profile.id === selected.id)?.score ?? 0,
        },
      },
    });
    offers.push(offer);
  }

  return {
    selectedProfiles,
    offers,
    selectedProfile: selectedProfiles[0] ?? null,
    offer: offers[0] ?? null,
    recruitmentRequest: null,
  };
}
