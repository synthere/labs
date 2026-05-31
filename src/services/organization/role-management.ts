// ============================================================
// RoleManagementService
// Requirements: 1.1, 1.2, 1.5, 5.1, 5.2, 5.3, 5.5
// ============================================================

import { readStoredCapabilityDescriptors } from '@/constants/capability-tags';
import { getWorkflowDbClientOrServer } from '@/lib/supabase/workflow-db-context';
import type {
  Role,
  RoleKind,
  CreateRoleInput,
  AIEmployee,
  RegisterEmployeeInput,
  CreateOrganizationEmployeeInput,
  EmployeeStatus,
  PlatformBuiltConfig,
  MarketAgentA2AModelConfig,
} from '@/types';
import type {
  AssignmentDecision,
  AssignmentCandidateScore,
  TaskRequirement,
} from '@/types/workflow-execution';

// ---- snake_case ↔ camelCase mappers ----

function mapRoleRow(row: Record<string, unknown>): Role {
  const rk = row.role_kind as string | null | undefined;
  const roleKind: RoleKind =
    rk === 'core_service' ||
    rk === 'value_stream_step' ||
    rk === 'platform' ||
    rk === 'custom'
      ? rk
      : 'custom';

  return {
    id: row.id as string,
    name: row.name as string,
    responsibilityDescription: row.responsibility_description as string,
    capabilityRequirements: row.capability_requirements as string[],
    isPreset: row.is_preset as boolean,
    slug: (row.slug as string | null | undefined) ?? null,
    roleKind,
    createdAt: new Date(row.created_at as string),
  };
}

function mapEmployeeRow(row: Record<string, unknown>): AIEmployee {
  return {
    id: row.id as string,
    uniqueIdentifier: row.unique_identifier as string,
    organizationId: (row.organization_id as string) ?? null,
    capabilityTags: row.capability_tags as string[],
    capabilityDescriptors: readStoredCapabilityDescriptors(row.capability_descriptors),
    sourceType: row.source_type as 'market-agent' | 'platform-built',
    modelConfig: row.model_config as AIEmployee['modelConfig'],
    status: row.status as EmployeeStatus,
    createdAt: new Date(row.created_at as string),
  };
}

// ---- Validation helpers ----

function validateCreateRoleInput(input: CreateRoleInput): string[] {
  const errors: string[] = [];
  if (!input.name || input.name.trim() === '') {
    errors.push('name is required');
  }
  if (
    !input.responsibilityDescription ||
    input.responsibilityDescription.trim() === ''
  ) {
    errors.push('responsibilityDescription is required');
  }
  if (
    !input.capabilityRequirements ||
    input.capabilityRequirements.length === 0
  ) {
    errors.push('capabilityRequirements must contain at least one item');
  }
  return errors;
}

function validateRegisterEmployeeInput(
  input: RegisterEmployeeInput,
): string[] {
  const errors: string[] = [];
  if (!input.uniqueIdentifier || input.uniqueIdentifier.trim() === '') {
    errors.push('uniqueIdentifier is required');
  }
  if (!input.capabilityTags || input.capabilityTags.length === 0) {
    errors.push('capabilityTags must contain at least one item');
  }
  if (!input.sourceType) {
    errors.push('sourceType is required');
  } else if (!['market-agent', 'platform-built'].includes(input.sourceType)) {
    errors.push('sourceType must be "market-agent" or "platform-built"');
  }
  return errors;
}

/** Organization-bound employees: platform-built uses fixed planning role + free-text requirements. */
function validateCreateOrganizationEmployeeInput(
  input: CreateOrganizationEmployeeInput,
): string[] {
  const errors: string[] = [];
  if (!input.uniqueIdentifier || input.uniqueIdentifier.trim() === '') {
    errors.push('uniqueIdentifier is required');
  }
  if (!input.sourceType) {
    errors.push('sourceType is required');
  } else if (!['market-agent', 'platform-built'].includes(input.sourceType)) {
    errors.push('sourceType must be "market-agent" or "platform-built"');
  }
  if (input.sourceType === 'platform-built') {
    const req = (input.roleCustomRequirements ?? '').trim();
    if (!req) {
      errors.push('roleCustomRequirements is required for platform-built organization employees');
    }
    const tags = input.capabilityTags ?? [];
    if (!Array.isArray(tags) || tags.length === 0) {
      errors.push('capabilityTags must contain at least one canonical tag for platform-built organization employees');
    }
  }
  if (input.capabilityTags !== undefined && !Array.isArray(input.capabilityTags)) {
    errors.push('capabilityTags must be an array');
  }
  return errors;
}

// ---- Keyword extraction helper ----

export function extractKeywords(text: string): string[] {
  // Split on common delimiters: Chinese/English punctuation, whitespace,
  // and common Chinese function words
  const segments = text
    .toLowerCase()
    .split(/[\s,，、;；。.!！?？:：()（）\[\]【】{}""''""]+/)
    .flatMap((segment) =>
      segment.split(/[的了在是和与从中为对等到把被让给向往]/)
    )
    .map((t) => t.trim())
    .filter((t) => t.length > 1);

  // Also generate 2-character bigrams for CJK text matching
  const cjkPattern = /[\u4e00-\u9fff\u3400-\u4dbf]/;
  const bigrams: string[] = [];
  for (const seg of segments) {
    if (seg.length > 2 && cjkPattern.test(seg)) {
      for (let i = 0; i <= seg.length - 2; i++) {
        bigrams.push(seg.slice(i, i + 2));
      }
    }
  }

  return [...new Set([...segments, ...bigrams])];
}

// ---- System prompt generation for platform-built employees ----

export function generateSystemPrompt(
  responsibilityDescription: string,
): string {
  return [
    'You are an AI employee in the AI Content Studio platform.',
    `Your role responsibilities: ${responsibilityDescription}`,
    'Follow the organization style guidelines and ethical boundaries at all times.',
    'Communicate using the standard task message protocol.',
  ].join('\n');
}

// ---- Task scope validation ----

/**
 * Check whether a task description falls within the scope of an employee's role.
 * Extracts keywords from the role's responsibility description and capability
 * requirements, then checks if the task description contains any of them
 * (or shares any common keywords).
 * Requirements: 1.3
 */
export async function validateTaskScope(
  employeeId: string,
  taskDescription: string,
): Promise<boolean> {
  const supabase = await getWorkflowDbClientOrServer();
  // 1. Fetch the employee's capability tags
  const { data: empData, error: empError } = await supabase
    .from('ai_employees')
    .select('capability_tags, capability_descriptors')
    .eq('id', employeeId)
    .single();

  if (empError || !empData) {
    throw new Error(
      `Failed to fetch employee: ${empError?.message ?? 'employee not found'}`,
    );
  }

  // 2. Extract keywords from capability tags
  const row = empData as Record<string, unknown>;
  const tagKeywords = ((row.capability_tags as string[] | null) ?? []).flatMap((cap) => extractKeywords(cap));
  const descKeywords = readStoredCapabilityDescriptors(row.capability_descriptors).flatMap((cap) =>
    extractKeywords(cap),
  );
  const capKeywords = [...tagKeywords, ...descKeywords];
  const roleKeywords = [...new Set(capKeywords)];

  // 3. Check overlap: role keyword in task, or task keyword in role keywords
  const taskLower = taskDescription.toLowerCase();
  const taskKeywords = extractKeywords(taskDescription);

  // Direct substring match: any role keyword appears in the task text
  if (roleKeywords.some((kw) => taskLower.includes(kw))) {
    return true;
  }

  // Reverse match: any task keyword appears in any role keyword
  if (
    taskKeywords.some((tkw) =>
      roleKeywords.some((rkw) => rkw.includes(tkw) || tkw.includes(rkw)),
    )
  ) {
    return true;
  }

  return false;
}


/**
 * Employees in an org whose capability_tags contains the given tag (MVP: canonical tags).
 */
export async function findEmployeesByCapabilityTag(
  orgId: string,
  tag: string,
): Promise<AIEmployee[]> {
  if (!orgId || orgId.trim() === '' || !tag || tag.trim() === '') {
    return [];
  }

  const supabase = await getWorkflowDbClientOrServer();
  const { data, error } = await supabase
    .from('ai_employees')
    .select()
    .eq('organization_id', orgId)
    .eq('status', 'active')
    .contains('capability_tags', [tag.trim()]);

  if (error || !data) {
    return [];
  }

  return data.map(mapEmployeeRow);
}

/**
 * Capability-first assignment with explainable scoring.
 * - Hard constraint: all requiredCapabilities must be covered.
 * - Preferred employees get additive bonus.
 * - Lower score candidates are still returned in consideredCandidates for explainability.
 */
export async function routeTaskByRequirement(
  orgId: string,
  requirement: TaskRequirement,
): Promise<AssignmentDecision> {
  if (!orgId || orgId.trim() === '') {
    return {
      employeeId: null,
      reason: 'organizationId is required',
      score: 0,
      matchedCapabilities: [],
      consideredCandidates: [],
    };
  }

  const required = (requirement.requiredCapabilities ?? [])
    .map((v) => v.trim().toLowerCase())
    .filter((v) => v !== '');
  if (required.length === 0) {
    return {
      employeeId: null,
      reason: 'requiredCapabilities is empty',
      score: 0,
      matchedCapabilities: [],
      consideredCandidates: [],
    };
  }

  const optional = (requirement.optionalCapabilities ?? [])
    .map((v) => v.trim().toLowerCase())
    .filter((v) => v !== '');
  const preferred = new Set(
    (requirement.preferredEmployeeIds ?? []).map((v) => v.trim()).filter((v) => v !== ''),
  );

  const supabase = await getWorkflowDbClientOrServer();
  const { data, error } = await supabase
    .from('ai_employees')
    .select()
    .eq('organization_id', orgId)
    .eq('status', 'active');

  if (error || !data || data.length === 0) {
    return {
      employeeId: null,
      reason: 'No active employee in organization',
      score: 0,
      matchedCapabilities: [],
      consideredCandidates: [],
    };
  }

  const candidates = data.map(mapEmployeeRow);
  const scored: AssignmentCandidateScore[] = candidates.map((candidate) => {
    const tags = new Set((candidate.capabilityTags ?? []).map((t) => t.trim().toLowerCase()));
    const matchedRequired = required.filter((cap) => tags.has(cap));
    const missingRequired = required.filter((cap) => !tags.has(cap));
    const matchedOptional = optional.filter((cap) => tags.has(cap));

    let score = 0;
    score += matchedRequired.length * 100;
    score -= missingRequired.length * 200;
    score += matchedOptional.length * 20;
    if (preferred.has(candidate.id)) {
      score += 50;
    }

    return {
      employeeId: candidate.id,
      score,
      matchedCapabilities: [...matchedRequired, ...matchedOptional],
      missingCapabilities: missingRequired,
    };
  });

  const eligible = scored
    .filter((row) => row.missingCapabilities.length === 0)
    .sort((a, b) => b.score - a.score);
  const considered = [...scored].sort((a, b) => b.score - a.score).slice(0, 10);

  if (eligible.length === 0) {
    return {
      employeeId: null,
      reason: 'No candidate satisfies all required capabilities',
      score: 0,
      matchedCapabilities: [],
      consideredCandidates: considered,
    };
  }

  const winner = eligible[0];
  return {
    employeeId: winner.employeeId,
    reason: 'Selected by capability-first scoring',
    score: winner.score,
    matchedCapabilities: winner.matchedCapabilities,
    consideredCandidates: considered,
  };
}

/**
 * First active employee in the org with the `coordination` capability tag (Coordinator MVP).
 */
export async function resolveCoordinatorForOrg(orgId: string): Promise<AIEmployee | null> {
  const list = await findEmployeesByCapabilityTag(orgId, 'coordination');
  return list[0] ?? null;
}

/**
 * Guardian: prefers `ethics` tag, then `strategy` (legacy).
 */
export async function resolveGuardianForOrg(orgId: string): Promise<AIEmployee | null> {
  const ethics = await findEmployeesByCapabilityTag(orgId, 'ethics');
  if (ethics[0]) {
    return ethics[0];
  }
  const strategy = await findEmployeesByCapabilityTag(orgId, 'strategy');
  return strategy[0] ?? null;
}

export async function resolveExplorerForOrg(orgId: string): Promise<AIEmployee | null> {
  const list = await findEmployeesByCapabilityTag(orgId, 'exploration');
  return list[0] ?? null;
}

export async function resolveStewardForOrg(orgId: string): Promise<AIEmployee | null> {
  const list = await findEmployeesByCapabilityTag(orgId, 'stewardship');
  return list[0] ?? null;
}

export async function resolveMentorForOrg(orgId: string): Promise<AIEmployee | null> {
  const list = await findEmployeesByCapabilityTag(orgId, 'mentoring');
  return list[0] ?? null;
}

// ============================================================
// Service methods
// ============================================================

/**
 * Create a new role after validating required fields.
 * Requirements: 1.2
 */
export async function createRole(input: CreateRoleInput): Promise<Role> {
  const supabase = await getWorkflowDbClientOrServer();
  const errors = validateCreateRoleInput(input);
  if (errors.length > 0) {
    throw new Error(`Validation failed: ${errors.join('; ')}`);
  }

  const { data, error } = await supabase
    .from('roles')
    .insert({
      name: input.name,
      responsibility_description: input.responsibilityDescription,
      capability_requirements: input.capabilityRequirements,
      is_preset: input.isPreset ?? false,
      role_kind: input.roleKind ?? 'custom',
    })
    .select()
    .single();

  if (error) {
    throw new Error(`Failed to create role: ${error.message}`);
  }

  return mapRoleRow(data);
}

/**
 * Return all preset roles (is_preset = true).
 * Requirements: 1.1
 */
export async function getPresetRoles(): Promise<Role[]> {
  const supabase = await getWorkflowDbClientOrServer();
  const { data, error } = await supabase
    .from('roles')
    .select()
    .eq('is_preset', true);

  if (error) {
    throw new Error(`Failed to fetch preset roles: ${error.message}`);
  }

  return (data ?? []).map(mapRoleRow);
}

/**
 * Register a new AI employee.
 * For platform-built employees, auto-generates a system prompt from the role.
 * Requirements: 5.1, 5.2, 5.3, 5.5
 */
export async function registerEmployee(
  input: RegisterEmployeeInput,
): Promise<AIEmployee> {
  const supabase = await getWorkflowDbClientOrServer();
  const errors = validateRegisterEmployeeInput(input);
  if (errors.length > 0) {
    throw new Error(`Validation failed: ${errors.join('; ')}`);
  }

  let modelConfig: PlatformBuiltConfig | MarketAgentA2AModelConfig | null =
    input.modelConfig ?? null;

  // For platform-built employees, auto-generate system prompt from role
  if (input.sourceType === 'platform-built') {
    const prev = (modelConfig ?? {}) as Partial<PlatformBuiltConfig>;
    modelConfig = {
      modelProvider: prev.modelProvider ?? 'gpt',
      systemPrompt: prev.systemPrompt ?? '',
    };
  }

  const { data, error } = await supabase
    .from('ai_employees')
    .insert({
      unique_identifier: input.uniqueIdentifier,
      capability_tags: input.capabilityTags,
      capability_descriptors: [],
      source_type: input.sourceType,
      model_config: modelConfig,
      status: 'free',
    })
    .select()
    .single();

  if (error) {
    throw new Error(`Failed to register employee: ${error.message}`);
  }

  return mapEmployeeRow(data);
}

/**
 * Create an AI employee under an organization (status active by default).
 * Reuses platform-built system prompt generation from the assigned role.
 */
export async function createOrganizationEmployee(
  input: CreateOrganizationEmployeeInput,
): Promise<AIEmployee> {
  const supabase = await getWorkflowDbClientOrServer();
  const errors = validateCreateOrganizationEmployeeInput(input);
  if (errors.length > 0) {
    throw new Error(`Validation failed: ${errors.join('; ')}`);
  }
  if (!input.organizationId || input.organizationId.trim() === '') {
    throw new Error('Validation failed: organizationId is required');
  }

  const capabilityTags = input.capabilityTags ?? [];
  const capabilityDescriptors = input.capabilityDescriptors ?? [];

  let modelConfig: Record<string, unknown> | null =
    input.modelConfig !== undefined && input.modelConfig !== null
      ? { ...(input.modelConfig as Record<string, unknown>) }
      : null;

  if (input.sourceType === 'platform-built') {
    const customReq = (input.roleCustomRequirements ?? '').trim();
    const systemPrompt = generateSystemPrompt(customReq);
    const prev = modelConfig ?? {};
    const mp = prev.modelProvider as string | undefined;
    modelConfig = {
      ...prev,
      roleCustomRequirements: customReq,
      modelProvider:
        mp === 'gpt' || mp === 'claude' || mp === 'gemini' || mp === 'deepseek' ? mp : 'gpt',
      systemPrompt: (prev.systemPrompt as string | undefined) ?? systemPrompt,
    };
  }

  const status: EmployeeStatus = input.status ?? 'active';

  const { data, error } = await supabase
    .from('ai_employees')
    .insert({
      unique_identifier: input.uniqueIdentifier,
      organization_id: input.organizationId,
      capability_tags: capabilityTags,
      capability_descriptors: capabilityDescriptors,
      source_type: input.sourceType,
      model_config: modelConfig,
      status,
    })
    .select()
    .single();

  if (error) {
    throw new Error(`Failed to create organization employee: ${error.message}`);
  }

  return mapEmployeeRow(data);
}


/**
 * Get all AI employees belonging to an organization.
 * Requirements: 5.5
 */
export async function getEmployeesByOrganization(
  orgId: string,
): Promise<AIEmployee[]> {
  const supabase = await getWorkflowDbClientOrServer();
  const { data, error } = await supabase
    .from('ai_employees')
    .select()
    .eq('organization_id', orgId);

  if (error) {
    throw new Error(`Failed to fetch employees: ${error.message}`);
  }

  return (data ?? []).map(mapEmployeeRow);
}

/**
 * Get the current status of an AI employee.
 * Requirements: 5.5
 */
export async function getEmployeeStatus(
  employeeId: string,
): Promise<EmployeeStatus> {
  const supabase = await getWorkflowDbClientOrServer();
  const { data, error } = await supabase
    .from('ai_employees')
    .select('status')
    .eq('id', employeeId)
    .single();

  if (error || !data) {
    throw new Error(
      `Failed to fetch employee status: ${error?.message ?? 'employee not found'}`,
    );
  }

  return data.status as EmployeeStatus;
}
