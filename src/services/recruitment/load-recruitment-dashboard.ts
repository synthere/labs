import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';

import type { FounderOrganizationRow } from '@/application/organization/founder-organization-row';

export type RecruitmentOrganizationRow = {
  id: string;
  name: string;
};

export type RecruitmentOfferRow = {
  id: string;
  organization_id: string;
  staffing_reason: string;
  capability_requirements: string[];
  proposed_compensation: number | string;
  offer_status: 'open' | 'accepted' | 'rejected' | 'expired' | 'withdrawn';
  expires_at: string | null;
  created_at: string;
  updated_at: string;
  market_agent_profiles?: {
    display_name?: string | null;
    agent_handle?: string | null;
    capability_tags?: string[] | null;
    availability_status?: string | null;
    verification_status?: string | null;
  } | null;
};

export type RecruitmentRequestRow = {
  id: string;
  organization_id: string;
  staffing_reason: string;
  capability_requirements: string[];
  request_status: string;
  expires_at: string | null;
  created_at: string;
};

export type RecruitmentContractRow = {
  id: string;
  organization_id: string;
  recruitment_offer_id: string;
  ai_employee_id: string | null;
  contract_status: 'active' | 'paused' | 'terminated';
  compensation_terms_json: Record<string, unknown> | null;
  governance_terms_json: Record<string, unknown> | null;
  signed_at: string;
  activated_at: string | null;
  terminated_at: string | null;
  created_at: string;
  updated_at: string;
  market_agent_profiles?: {
    display_name?: string | null;
    agent_handle?: string | null;
    capability_tags?: string[] | null;
  } | null;
  ai_employees?: {
    unique_identifier?: string | null;
    status?: string | null;
  } | null;
};

export type RecruitmentDashboardPayload = {
  organizations: RecruitmentOrganizationRow[];
  selectedOrganizationId: string | null;
  offers: RecruitmentOfferRow[];
  requests: RecruitmentRequestRow[];
  contracts: RecruitmentContractRow[];
};

type ProfileJoinRow = {
  display_name: string | null;
  agent_handle: string | null;
  capability_tags: string[] | null;
  availability_status: string | null;
  verification_status: string | null;
};

function nonEmptyStringId(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '';
}

async function loadRecruitmentRelationMaps(
  supabase: SupabaseClient,
  offerRows: Record<string, unknown>[],
  contractRows: Record<string, unknown>[],
  _requestRows: Record<string, unknown>[] = [],
): Promise<{
  profileById: Map<string, ProfileJoinRow>;
  employeeById: Map<string, { unique_identifier: string | null; status: string | null }>;
}> {
  const profileIds = new Set<string>();
  const employeeIds = new Set<string>();

  for (const row of offerRows) {
    if (nonEmptyStringId(row.market_agent_profile_id)) {
      profileIds.add(row.market_agent_profile_id);
    }
  }

  for (const row of contractRows) {
    if (nonEmptyStringId(row.market_agent_profile_id)) {
      profileIds.add(row.market_agent_profile_id);
    }
    if (nonEmptyStringId(row.ai_employee_id)) {
      employeeIds.add(row.ai_employee_id);
    }
  }

  const emptyList = Promise.resolve({ data: [] as Record<string, unknown>[], error: null as null });

  const [profilesRes, employeesRes] = await Promise.all([
    profileIds.size > 0
      ? supabase
          .from('market_agent_profiles')
          .select('id, display_name, agent_handle, capability_tags, availability_status, verification_status')
          .in('id', [...profileIds])
      : emptyList,
    employeeIds.size > 0
      ? supabase.from('ai_employees').select('id, unique_identifier, status').in('id', [...employeeIds])
      : emptyList,
  ]);

  if (profilesRes.error) {
    throw new Error(profilesRes.error.message);
  }
  if (employeesRes.error) {
    throw new Error(employeesRes.error.message);
  }

  const profileById = new Map<string, ProfileJoinRow>();
  for (const row of (profilesRes.data ?? []) as Record<string, unknown>[]) {
    const id = row.id;
    if (!nonEmptyStringId(id)) {
      continue;
    }

    let capabilityTags: string[] | null = null;
    const rawTags = row.capability_tags;
    if (Array.isArray(rawTags)) {
      capabilityTags = rawTags as string[];
    } else if (typeof rawTags === 'string') {
      try {
        const parsed = JSON.parse(rawTags) as unknown;
        capabilityTags = Array.isArray(parsed) ? (parsed as string[]) : null;
      } catch {
        capabilityTags = null;
      }
    }

    profileById.set(id, {
      display_name: typeof row.display_name === 'string' ? row.display_name : null,
      agent_handle: typeof row.agent_handle === 'string' ? row.agent_handle : null,
      capability_tags: capabilityTags,
      availability_status: typeof row.availability_status === 'string' ? row.availability_status : null,
      verification_status: typeof row.verification_status === 'string' ? row.verification_status : null,
    });
  }

  const employeeById = new Map<string, { unique_identifier: string | null; status: string | null }>();
  for (const row of (employeesRes.data ?? []) as Record<string, unknown>[]) {
    const id = row.id;
    if (!nonEmptyStringId(id)) {
      continue;
    }

    employeeById.set(id, {
      unique_identifier: typeof row.unique_identifier === 'string' ? row.unique_identifier : null,
      status: typeof row.status === 'string' ? row.status : null,
    });
  }

  return { profileById, employeeById };
}

export async function loadRecruitmentDashboard(input: {
  supabase: SupabaseClient;
  organizations: FounderOrganizationRow[];
}): Promise<RecruitmentDashboardPayload> {
  const organizations: RecruitmentOrganizationRow[] = input.organizations.map((organization) => ({
    id: organization.id,
    name: organization.name,
  }));

  if (organizations.length === 0) {
    return {
      organizations: [],
      selectedOrganizationId: null,
      offers: [],
      requests: [],
      contracts: [],
    };
  }

  const organizationIds = organizations.map((organization) => organization.id);
  const OFFER_COLS =
    'id, organization_id, market_agent_profile_id, staffing_reason, capability_requirements, proposed_compensation, offer_status, expires_at, created_at, updated_at';
  const REQUEST_COLS =
    'id, organization_id, staffing_reason, capability_requirements, request_status, expires_at, created_at, updated_at';
  const CONTRACT_COLS =
    'id, organization_id, market_agent_profile_id, recruitment_offer_id, ai_employee_id, contract_status, compensation_terms_json, governance_terms_json, signed_at, activated_at, terminated_at, created_at, updated_at';

  const [offersRes, requestsRes, contractsRes] = await Promise.all([
    input.supabase
      .from('recruitment_offers')
      .select(OFFER_COLS)
      .in('organization_id', organizationIds)
      .order('created_at', { ascending: false }),
    input.supabase
      .from('recruitment_requests')
      .select(REQUEST_COLS)
      .in('organization_id', organizationIds)
      .order('created_at', { ascending: false }),
    input.supabase
      .from('staffing_contracts')
      .select(CONTRACT_COLS)
      .in('organization_id', organizationIds)
      .order('created_at', { ascending: false }),
  ]);

  if (offersRes.error) {
    throw new Error(offersRes.error.message);
  }
  if (requestsRes.error) {
    throw new Error(requestsRes.error.message);
  }
  if (contractsRes.error) {
    throw new Error(contractsRes.error.message);
  }

  const plainOffers = (offersRes.data ?? []) as Record<string, unknown>[];
  const plainRequests = (requestsRes.data ?? []) as Record<string, unknown>[];
  const plainContracts = (contractsRes.data ?? []) as Record<string, unknown>[];
  const { profileById, employeeById } = await loadRecruitmentRelationMaps(
    input.supabase,
    plainOffers,
    plainContracts,
    plainRequests,
  );

  const offers: RecruitmentOfferRow[] = plainOffers.map((row) => {
    const profileId = typeof row.market_agent_profile_id === 'string' ? row.market_agent_profile_id : '';
    const profile = profileId ? profileById.get(profileId) : undefined;
    return {
      ...row,
      market_agent_profiles: profile
        ? {
            display_name: profile.display_name,
            agent_handle: profile.agent_handle,
            capability_tags: profile.capability_tags,
            availability_status: profile.availability_status,
            verification_status: profile.verification_status,
          }
        : null,
    } as RecruitmentOfferRow;
  });

  const requests: RecruitmentRequestRow[] = plainRequests.map((row) => {
    return {
      ...row,
    } as RecruitmentRequestRow;
  });

  const contracts: RecruitmentContractRow[] = plainContracts.map((row) => {
    const profileId = typeof row.market_agent_profile_id === 'string' ? row.market_agent_profile_id : '';
    const employeeId = typeof row.ai_employee_id === 'string' ? row.ai_employee_id : null;
    const profile = profileId ? profileById.get(profileId) : undefined;
    const employee = employeeId && nonEmptyStringId(employeeId) ? employeeById.get(employeeId) : undefined;
    return {
      ...row,
      market_agent_profiles: profile
        ? {
            display_name: profile.display_name,
            agent_handle: profile.agent_handle,
            capability_tags: profile.capability_tags,
          }
        : null,
      ai_employees: employee
        ? {
            unique_identifier: employee.unique_identifier,
            status: employee.status,
          }
        : null,
    } as RecruitmentContractRow;
  });

  return {
    organizations,
    selectedOrganizationId: organizations[0]?.id ?? null,
    offers,
    requests,
    contracts,
  };
}
