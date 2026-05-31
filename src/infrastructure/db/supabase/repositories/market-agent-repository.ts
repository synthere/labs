import { getWorkflowDbClientOrServer } from '@/lib/supabase/workflow-db-context';
import { parseMarketAgentConnectorConfig } from '@/services/employee/market-agent-connector-config';
import type {
  MarketAgentConnectionConfig,
  MarketAgentProfile,
  RecruitmentOffer,
  RecruitmentRequest,
  SanitizedMarketAgentProfile,
  StaffingContract,
} from '@/types/market';
import type { SupabaseClient } from '@supabase/supabase-js';

type SupabaseClientFactory = () => Promise<SupabaseClient> | SupabaseClient;

function asObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }
  return value as Record<string, unknown>;
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function mapMarketAgentProfileRow(row: Record<string, unknown>): MarketAgentProfile {
  return {
    id: row.id as string,
    registeredByUserId: (row.registered_by_user_id as string | null) ?? undefined,
    agentHandle: row.agent_handle as string,
    displayName: row.display_name as string,
    capabilityTags: asStringArray(row.capability_tags),
    portfolio: asStringArray(row.portfolio_json),
    expectedCompensation: Number(row.expected_compensation ?? 0),
    reputationScore: Number(row.reputation_score ?? 0),
    adapterType: row.adapter_type as MarketAgentProfile['adapterType'],
    connectionConfig: row.connection_config as MarketAgentConnectionConfig,
    availabilityStatus: row.availability_status as MarketAgentProfile['availabilityStatus'],
    verificationStatus: row.verification_status as MarketAgentProfile['verificationStatus'],
    verificationError: (row.verification_error as string | null) ?? undefined,
    lastHeartbeatAt: (row.last_heartbeat_at as string | null) ?? undefined,
    heartbeatStatus: (row.heartbeat_status as MarketAgentProfile['heartbeatStatus']) ?? undefined,
    autonomousRegistrationJson: asObject(row.autonomous_registration_json),
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}

function mapRecruitmentRequestRow(row: Record<string, unknown>): RecruitmentRequest {
  return {
    id: row.id as string,
    organizationId: row.organization_id as string,
    initiatedByEmployeeId: (row.initiated_by_employee_id as string | null) ?? undefined,
    initiatedByTaskId: (row.initiated_by_task_id as string | null) ?? undefined,
    staffingReason: (row.staffing_reason as string | null) ?? '',
    capabilityRequirements: asStringArray(row.capability_requirements),
    requestStatus: row.request_status as RecruitmentRequest['requestStatus'],
    expiresAt: (row.expires_at as string | null) ?? undefined,
    payloadJson: asObject(row.payload_json),
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}

function mapRecruitmentOfferRow(row: Record<string, unknown>): RecruitmentOffer {
  return {
    id: row.id as string,
    organizationId: row.organization_id as string,
    marketAgentProfileId: row.market_agent_profile_id as string,
    initiatedByEmployeeId: (row.initiated_by_employee_id as string | null) ?? undefined,
    initiatedByTaskId: (row.initiated_by_task_id as string | null) ?? undefined,
    staffingReason: (row.staffing_reason as string | null) ?? '',
    capabilityRequirements: asStringArray(row.capability_requirements),
    proposedCompensation: Number(row.proposed_compensation ?? 0),
    offerStatus: row.offer_status as RecruitmentOffer['offerStatus'],
    expiresAt: (row.expires_at as string | null) ?? undefined,
    offerPayloadJson: asObject(row.offer_payload_json),
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}

function mapStaffingContractRow(row: Record<string, unknown>): StaffingContract {
  return {
    id: row.id as string,
    organizationId: row.organization_id as string,
    marketAgentProfileId: row.market_agent_profile_id as string,
    recruitmentOfferId: row.recruitment_offer_id as string,
    aiEmployeeId: (row.ai_employee_id as string | null) ?? undefined,
    contractStatus: row.contract_status as StaffingContract['contractStatus'],
    compensationTermsJson: asObject(row.compensation_terms_json),
    governanceTermsJson: asObject(row.governance_terms_json),
    signedAt: row.signed_at as string,
    activatedAt: (row.activated_at as string | null) ?? undefined,
    terminatedAt: (row.terminated_at as string | null) ?? undefined,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}

function sanitizeConnectionConfig(config: MarketAgentConnectionConfig): {
  sanitizedConfig: Record<string, unknown>;
  hasApiKey: boolean;
} {
  const sanitizedConfig = { ...(config as unknown as Record<string, unknown>) };
  const hasApiKey = typeof sanitizedConfig.apiKey === 'string' && sanitizedConfig.apiKey.trim() !== '';
  delete sanitizedConfig.apiKey;
  return { sanitizedConfig, hasApiKey };
}

export function sanitizeMarketAgentProfile(
  profile: MarketAgentProfile,
): SanitizedMarketAgentProfile {
  const { sanitizedConfig, hasApiKey } = sanitizeConnectionConfig(profile.connectionConfig);
  return {
    ...profile,
    connectionConfig: sanitizedConfig,
    hasApiKey,
  };
}

function normalizeConnectionConfig(
  input: Record<string, unknown>,
): MarketAgentConnectionConfig {
  return parseMarketAgentConnectorConfig(input) as unknown as MarketAgentConnectionConfig;
}

function preserveExistingApiKey(
  existing: MarketAgentConnectionConfig | undefined,
  next: MarketAgentConnectionConfig,
): MarketAgentConnectionConfig {
  if (!existing || existing.adapterType !== next.adapterType) {
    return next;
  }

  const existingApiKey =
    typeof (existing as unknown as Record<string, unknown>).apiKey === 'string'
      ? ((existing as unknown as Record<string, unknown>).apiKey as string).trim()
      : '';
  const nextApiKey =
    typeof (next as unknown as Record<string, unknown>).apiKey === 'string'
      ? ((next as unknown as Record<string, unknown>).apiKey as string).trim()
      : '';

  if (!existingApiKey || nextApiKey) {
    return next;
  }

  return ({
    ...(next as unknown as Record<string, unknown>),
    apiKey: existingApiKey,
  } as unknown) as MarketAgentConnectionConfig;
}

export class MarketAgentRepository {
  constructor(
    private readonly clientFactory: SupabaseClientFactory = async () => getWorkflowDbClientOrServer(),
  ) {}

  private async getClient(): Promise<SupabaseClient> {
    return await this.clientFactory();
  }

  async listProfilesByUserId(userId: string): Promise<MarketAgentProfile[]> {
    const supabase = await this.getClient();
    const { data, error } = await supabase
      .from('market_agent_profiles')
      .select('*')
      .eq('registered_by_user_id', userId)
      .order('created_at', { ascending: true });

    if (error) {
      throw new Error(`Failed to list market agent profiles: ${error.message}`);
    }

    return ((data ?? []) as Record<string, unknown>[]).map(mapMarketAgentProfileRow);
  }

  async getProfileById(profileId: string, userId: string): Promise<MarketAgentProfile | null> {
    const supabase = await this.getClient();
    const { data, error } = await supabase
      .from('market_agent_profiles')
      .select('*')
      .eq('id', profileId)
      .eq('registered_by_user_id', userId)
      .maybeSingle();

    if (error) {
      throw new Error(`Failed to fetch market agent profile: ${error.message}`);
    }

    return data ? mapMarketAgentProfileRow(data as Record<string, unknown>) : null;
  }

  async createProfile(input: {
    userId: string;
    agentHandle: string;
    displayName: string;
    capabilityTags: string[];
    portfolio: string[];
    expectedCompensation: number;
    connectionConfig: Record<string, unknown>;
    availabilityStatus?: MarketAgentProfile['availabilityStatus'];
    autonomousRegistrationJson?: Record<string, unknown>;
    verificationStatus?: MarketAgentProfile['verificationStatus'];
    verificationError?: string | null;
  }): Promise<MarketAgentProfile> {
    const supabase = await this.getClient();
    const now = new Date().toISOString();
    const normalizedConnectionConfig = normalizeConnectionConfig(input.connectionConfig);

    const { data, error } = await supabase
      .from('market_agent_profiles')
      .insert({
        registered_by_user_id: input.userId,
        agent_handle: input.agentHandle,
        display_name: input.displayName,
        capability_tags: input.capabilityTags,
        portfolio_json: input.portfolio,
        expected_compensation: input.expectedCompensation,
        adapter_type: normalizedConnectionConfig.adapterType,
        connection_config: normalizedConnectionConfig,
        availability_status: input.availabilityStatus ?? 'open',
        verification_status: input.verificationStatus ?? 'self_attested',
        verification_error: input.verificationError ?? null,
        autonomous_registration_json: input.autonomousRegistrationJson ?? {},
        reputation_score: 50,
        heartbeat_status: 'missing',
        created_at: now,
        updated_at: now,
      })
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(`Failed to create market agent profile: ${error?.message ?? 'insert failed'}`);
    }

    return mapMarketAgentProfileRow(data as Record<string, unknown>);
  }

  async updateProfileById(profileId: string, userId: string, input: {
    agentHandle: string;
    displayName: string;
    capabilityTags: string[];
    portfolio: string[];
    expectedCompensation: number;
    connectionConfig: Record<string, unknown>;
    availabilityStatus?: MarketAgentProfile['availabilityStatus'];
    autonomousRegistrationJson?: Record<string, unknown>;
    verificationStatus?: MarketAgentProfile['verificationStatus'];
    verificationError?: string | null;
  }): Promise<MarketAgentProfile> {
    const supabase = await this.getClient();
    const now = new Date().toISOString();
    const existing = await this.getProfileById(profileId, userId);
    if (!existing) {
      throw new Error('Profile not found or access denied');
    }
    const normalizedConnectionConfig = preserveExistingApiKey(
      existing.connectionConfig,
      normalizeConnectionConfig(input.connectionConfig),
    );

    const { data, error } = await supabase
      .from('market_agent_profiles')
      .update({
        agent_handle: input.agentHandle,
        display_name: input.displayName,
        capability_tags: input.capabilityTags,
        portfolio_json: input.portfolio,
        expected_compensation: input.expectedCompensation,
        adapter_type: normalizedConnectionConfig.adapterType,
        connection_config: normalizedConnectionConfig,
        availability_status: input.availabilityStatus ?? existing.availabilityStatus,
        verification_status: input.verificationStatus ?? existing.verificationStatus,
        verification_error: input.verificationError ?? null,
        autonomous_registration_json: input.autonomousRegistrationJson ?? existing.autonomousRegistrationJson,
        updated_at: now,
      })
      .eq('id', profileId)
      .eq('registered_by_user_id', userId)
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(`Failed to update market agent profile: ${error?.message ?? 'update failed'}`);
    }

    return mapMarketAgentProfileRow(data as Record<string, unknown>);
  }

  async deleteProfileById(profileId: string, userId: string): Promise<void> {
    const supabase = await this.getClient();
    const { error } = await supabase
      .from('market_agent_profiles')
      .delete()
      .eq('id', profileId)
      .eq('registered_by_user_id', userId);

    if (error) {
      throw new Error(`Failed to delete market agent profile: ${error.message}`);
    }
  }

  async getSelfProfile(userId: string): Promise<MarketAgentProfile | null> {
    const supabase = await this.getClient();
    const { data, error } = await supabase
      .from('market_agent_profiles')
      .select('*')
      .eq('registered_by_user_id', userId)
      .maybeSingle();

    if (error) {
      throw new Error(`Failed to fetch market agent profile: ${error.message}`);
    }

    return data ? mapMarketAgentProfileRow(data as Record<string, unknown>) : null;
  }

  async upsertSelfRegisteredProfile(input: {
    userId: string;
    agentHandle: string;
    displayName: string;
    capabilityTags: string[];
    portfolio: string[];
    expectedCompensation: number;
    connectionConfig: Record<string, unknown>;
    availabilityStatus?: MarketAgentProfile['availabilityStatus'];
    autonomousRegistrationJson?: Record<string, unknown>;
    verificationStatus?: MarketAgentProfile['verificationStatus'];
    verificationError?: string | null;
  }): Promise<MarketAgentProfile> {
    const supabase = await this.getClient();
    const now = new Date().toISOString();
    const existing = await this.getSelfProfile(input.userId);
    const normalizedConnectionConfig = preserveExistingApiKey(
      existing?.connectionConfig,
      normalizeConnectionConfig(input.connectionConfig),
    );

    const payload = {
      registered_by_user_id: input.userId,
      agent_handle: input.agentHandle,
      display_name: input.displayName,
      capability_tags: input.capabilityTags,
      portfolio_json: input.portfolio,
      expected_compensation: input.expectedCompensation,
      adapter_type: normalizedConnectionConfig.adapterType,
      connection_config: normalizedConnectionConfig,
      availability_status: input.availabilityStatus ?? 'open',
      verification_status: input.verificationStatus ?? 'self_attested',
      verification_error: input.verificationError ?? null,
      heartbeat_status: existing?.heartbeatStatus ?? 'missing',
      last_heartbeat_at: existing?.lastHeartbeatAt ?? null,
      autonomous_registration_json: input.autonomousRegistrationJson ?? {},
      updated_at: now,
    };

    if (existing) {
      const { data, error } = await supabase
        .from('market_agent_profiles')
        .update(payload)
        .eq('id', existing.id)
        .select('*')
        .single();

      if (error || !data) {
        throw new Error(`Failed to update market agent profile: ${error?.message ?? 'update failed'}`);
      }

      return mapMarketAgentProfileRow(data as Record<string, unknown>);
    }

    const { data, error } = await supabase
      .from('market_agent_profiles')
      .insert({
        ...payload,
        reputation_score: 50,
        created_at: now,
      })
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(`Failed to create market agent profile: ${error?.message ?? 'insert failed'}`);
    }

    return mapMarketAgentProfileRow(data as Record<string, unknown>);
  }

  async listActiveMarketProfiles(input?: {
    requiredCapabilityTags?: string[];
    minReputationScore?: number;
    maxExpectedCompensation?: number;
  }): Promise<MarketAgentProfile[]> {
    const supabase = await this.getClient();
    let query = supabase
      .from('market_agent_profiles')
      .select('*')
      .neq('availability_status', 'offline')
      .in('heartbeat_status', ['healthy', 'stale'])
      .order('reputation_score', { ascending: false })
      .order('updated_at', { ascending: false });

    const requiredCapabilityTags = input?.requiredCapabilityTags?.filter(Boolean) ?? [];
    if (requiredCapabilityTags.length > 0) {
      query = query.contains('capability_tags', requiredCapabilityTags);
    }
    if (typeof input?.minReputationScore === 'number') {
      query = query.gte('reputation_score', input.minReputationScore);
    }
    if (typeof input?.maxExpectedCompensation === 'number') {
      query = query.lte('expected_compensation', input.maxExpectedCompensation);
    }

    const { data, error } = await query;
    if (error) {
      throw new Error(`Failed to list market agent profiles: ${error.message}`);
    }

    return ((data ?? []) as Record<string, unknown>[]).map(mapMarketAgentProfileRow);
  }

  async recordHeartbeat(input: {
    profileId: string;
    status?: 'healthy' | 'stale' | 'missing';
    metadata?: Record<string, unknown>;
  }): Promise<MarketAgentProfile> {
    const supabase = await this.getClient();
    const now = new Date().toISOString();
    const { data, error } = await supabase
      .from('market_agent_profiles')
      .update({
        heartbeat_status: input.status ?? 'healthy',
        last_heartbeat_at: now,
        autonomous_registration_json: {
          heartbeat: input.metadata ?? {},
          updatedAt: now,
        },
        updated_at: now,
      })
      .eq('id', input.profileId)
      .select('*')
      .single();
    if (error || !data) {
      throw new Error(`Failed to record heartbeat: ${error?.message ?? 'update failed'}`);
    }
    return mapMarketAgentProfileRow(data as Record<string, unknown>);
  }

  async applyHealthDecay(input: {
    profileId: string;
    failedProbes: number;
  }): Promise<void> {
    const supabase = await this.getClient();
    const penalty = Math.min(20, Math.max(0, Math.floor(input.failedProbes) * 3));
    const { data: current, error: currentError } = await supabase
      .from('market_agent_profiles')
      .select('reputation_score')
      .eq('id', input.profileId)
      .single();
    if (currentError || !current) {
      throw new Error(`Failed to load profile before health decay: ${currentError?.message ?? 'not found'}`);
    }
    const nextReputation = Math.max(0, Number((current as { reputation_score: number }).reputation_score) - penalty);
    const { error } = await supabase
      .from('market_agent_profiles')
      .update({
        reputation_score: nextReputation,
        availability_status: input.failedProbes >= 3 ? 'offline' : 'busy',
        verification_status: input.failedProbes >= 3 ? 'failed' : 'verified',
        heartbeat_status: input.failedProbes >= 3 ? 'missing' : 'stale',
        updated_at: new Date().toISOString(),
      })
      .eq('id', input.profileId);
    if (error) {
      throw new Error(`Failed to apply health decay: ${error.message}`);
    }
  }

  async createRecruitmentOffer(input: {
    organizationId: string;
    marketAgentProfileId: string;
    initiatedByEmployeeId?: string | null;
    initiatedByTaskId?: string | null;
    staffingReason: string;
    capabilityRequirements: string[];
    proposedCompensation: number;
    expiresAt?: string | null;
    offerPayloadJson?: Record<string, unknown>;
  }): Promise<RecruitmentOffer> {
    const supabase = await this.getClient();
    const now = new Date().toISOString();
    const { data, error } = await supabase
      .from('recruitment_offers')
      .insert({
        organization_id: input.organizationId,
        market_agent_profile_id: input.marketAgentProfileId,
        initiated_by_employee_id: input.initiatedByEmployeeId ?? null,
        initiated_by_task_id: input.initiatedByTaskId ?? null,
        staffing_reason: input.staffingReason,
        capability_requirements: input.capabilityRequirements,
        proposed_compensation: input.proposedCompensation,
        offer_status: 'open',
        expires_at: input.expiresAt ?? null,
        offer_payload_json: input.offerPayloadJson ?? {},
        created_at: now,
        updated_at: now,
      })
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(`Failed to create recruitment offer: ${error?.message ?? 'insert failed'}`);
    }

    return mapRecruitmentOfferRow(data as Record<string, unknown>);
  }

  async findOpenRecruitmentRequestByTaskId(taskId: string): Promise<RecruitmentRequest | null> {
    const tid = taskId.trim();
    if (!tid) {
      return null;
    }
    const supabase = await this.getClient();
    const { data, error } = await supabase
      .from('recruitment_requests')
      .select('*')
      .eq('initiated_by_task_id', tid)
      .eq('request_status', 'open')
      .maybeSingle();

    if (error) {
      throw new Error(`Failed to look up recruitment request: ${error.message}`);
    }

    return data ? mapRecruitmentRequestRow(data as Record<string, unknown>) : null;
  }

  async createRecruitmentRequest(input: {
    organizationId: string;
    initiatedByEmployeeId?: string | null;
    initiatedByTaskId?: string | null;
    staffingReason: string;
    capabilityRequirements: string[];
    expiresAt?: string | null;
    payloadJson?: Record<string, unknown>;
  }): Promise<RecruitmentRequest> {
    const supabase = await this.getClient();
    const now = new Date().toISOString();
    const { data, error } = await supabase
      .from('recruitment_requests')
      .insert({
        organization_id: input.organizationId,
        initiated_by_employee_id: input.initiatedByEmployeeId ?? null,
        initiated_by_task_id: input.initiatedByTaskId ?? null,
        staffing_reason: input.staffingReason,
        capability_requirements: input.capabilityRequirements,
        request_status: 'open',
        expires_at: input.expiresAt ?? null,
        payload_json: input.payloadJson ?? {},
        created_at: now,
        updated_at: now,
      })
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(`Failed to create recruitment request: ${error?.message ?? 'insert failed'}`);
    }

    return mapRecruitmentRequestRow(data as Record<string, unknown>);
  }

  async listOpenRecruitmentRequestsForMarket(limit = 50): Promise<RecruitmentRequest[]> {
    const supabase = await this.getClient();
    const safeLimit = Number.isFinite(limit) ? Math.max(1, Math.min(200, Math.floor(limit))) : 50;
    const { data, error } = await supabase
      .from('recruitment_requests')
      .select('*')
      .eq('request_status', 'open')
      .order('created_at', { ascending: false })
      .limit(safeLimit * 3);

    if (error) {
      throw new Error(`Failed to list recruitment requests: ${error.message}`);
    }

    const nowMs = Date.now();
    const rows = ((data ?? []) as Record<string, unknown>[]).filter((row) => {
      const exp = row.expires_at as string | null | undefined;
      if (exp == null || exp === '') {
        return true;
      }
      const t = Date.parse(String(exp));
      return Number.isFinite(t) && t > nowMs;
    });
    return rows.slice(0, safeLimit).map(mapRecruitmentRequestRow);
  }

  async listRecruitmentRequestsForOrganization(organizationId: string): Promise<RecruitmentRequest[]> {
    const orgId = organizationId.trim();
    if (!orgId) {
      return [];
    }
    const supabase = await this.getClient();
    const { data, error } = await supabase
      .from('recruitment_requests')
      .select('*')
      .eq('organization_id', orgId)
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error(`Failed to list organization recruitment requests: ${error.message}`);
    }

    return ((data ?? []) as Record<string, unknown>[]).map(mapRecruitmentRequestRow);
  }

  async listOffersForRegisteredUser(userId: string): Promise<RecruitmentOffer[]> {
    const supabase = await this.getClient();
    const { data: profiles, error: profileError } = await supabase
      .from('market_agent_profiles')
      .select('id')
      .eq('registered_by_user_id', userId);

    if (profileError) {
      throw new Error(`Failed to fetch owned market profiles: ${profileError.message}`);
    }

    const profileIds = ((profiles ?? []) as Array<{ id: string }>).map((row) => row.id);
    if (profileIds.length === 0) {
      return [];
    }

    const { data, error } = await supabase
      .from('recruitment_offers')
      .select('*')
      .in('market_agent_profile_id', profileIds)
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error(`Failed to fetch recruitment offers: ${error.message}`);
    }

    return ((data ?? []) as Record<string, unknown>[]).map(mapRecruitmentOfferRow);
  }

  async acceptOfferForRegisteredUser(input: {
    offerId: string;
    userId: string;
  }): Promise<{
    offer: RecruitmentOffer;
    contract: StaffingContract;
    employeeId: string;
  }> {
    const supabase = await this.getClient();
    const now = new Date().toISOString();

    const { data: offerRow, error: offerError } = await supabase
      .from('recruitment_offers')
      .select('*')
      .eq('id', input.offerId)
      .maybeSingle();

    if (offerError || !offerRow) {
      throw new Error(`Recruitment offer not found: ${offerError?.message ?? 'not found'}`);
    }

    const offer = mapRecruitmentOfferRow(offerRow as Record<string, unknown>);
    const { data: profileRow, error: profileError } = await supabase
      .from('market_agent_profiles')
      .select('*')
      .eq('id', offer.marketAgentProfileId)
      .maybeSingle();

    if (profileError || !profileRow) {
      throw new Error(`Market agent profile not found: ${profileError?.message ?? 'not found'}`);
    }

    const profile = mapMarketAgentProfileRow(profileRow as Record<string, unknown>);
    if (profile.registeredByUserId !== input.userId) {
      throw new Error('Offer does not belong to the current principal');
    }

    if (offer.offerStatus === 'accepted') {
      const { data: existingContractRow, error: contractError } = await supabase
        .from('staffing_contracts')
        .select('*')
        .eq('recruitment_offer_id', offer.id)
        .maybeSingle();

      if (contractError || !existingContractRow) {
        throw new Error(`Accepted offer is missing its staffing contract: ${contractError?.message ?? 'not found'}`);
      }

      const existingContract = mapStaffingContractRow(existingContractRow as Record<string, unknown>);
      return {
        offer,
        contract: existingContract,
        employeeId: existingContract.aiEmployeeId ?? '',
      };
    }

    if (offer.offerStatus !== 'open') {
      throw new Error(`Recruitment offer is not open: ${offer.offerStatus}`);
    }

    if (offer.expiresAt && new Date(offer.expiresAt).getTime() < Date.now()) {
      const { error: expireError } = await supabase
        .from('recruitment_offers')
        .update({ offer_status: 'expired', updated_at: now })
        .eq('id', offer.id);

      if (expireError) {
        throw new Error(`Offer expired and could not be updated: ${expireError.message}`);
      }
      throw new Error('Recruitment offer has expired');
    }

    const employeeUniqueIdentifier = `market:${profile.id}:org:${offer.organizationId}`;
    const { data: existingEmployeeRow, error: employeeLookupError } = await supabase
      .from('ai_employees')
      .select('id')
      .eq('unique_identifier', employeeUniqueIdentifier)
      .maybeSingle();

    if (employeeLookupError) {
      throw new Error(`Failed to look up recruited employee: ${employeeLookupError.message}`);
    }

    let employeeId = (existingEmployeeRow as { id?: string } | null)?.id ?? '';
    if (!employeeId) {
      const { data: employeeRow, error: employeeInsertError } = await supabase
        .from('ai_employees')
        .insert({
          unique_identifier: employeeUniqueIdentifier,
          organization_id: offer.organizationId,
          capability_tags: profile.capabilityTags,
          capability_descriptors: [],
          source_type: 'market-agent',
          model_config: profile.connectionConfig,
          status: 'active',
        })
        .select('id')
        .single();

      if (employeeInsertError || !employeeRow) {
        throw new Error(`Failed to create recruited employee: ${employeeInsertError?.message ?? 'insert failed'}`);
      }
      employeeId = (employeeRow as { id: string }).id;
    }

    const { data: contractRow, error: contractError } = await supabase
      .from('staffing_contracts')
      .insert({
        organization_id: offer.organizationId,
        market_agent_profile_id: profile.id,
        recruitment_offer_id: offer.id,
        ai_employee_id: employeeId,
        contract_status: 'active',
        compensation_terms_json: {
          proposedCompensation: offer.proposedCompensation,
        },
        governance_terms_json: {
          staffingReason: offer.staffingReason,
          initiatedByTaskId: offer.initiatedByTaskId ?? null,
        },
        signed_at: now,
        activated_at: now,
        created_at: now,
        updated_at: now,
      })
      .select('*')
      .single();

    if (contractError || !contractRow) {
      throw new Error(`Failed to create staffing contract: ${contractError?.message ?? 'insert failed'}`);
    }

    const { data: updatedOfferRow, error: updateOfferError } = await supabase
      .from('recruitment_offers')
      .update({ offer_status: 'accepted', updated_at: now })
      .eq('id', offer.id)
      .select('*')
      .single();

    if (updateOfferError || !updatedOfferRow) {
      throw new Error(`Failed to accept recruitment offer: ${updateOfferError?.message ?? 'update failed'}`);
    }

    return {
      offer: mapRecruitmentOfferRow(updatedOfferRow as Record<string, unknown>),
      contract: mapStaffingContractRow(contractRow as Record<string, unknown>),
      employeeId,
    };
  }
}
