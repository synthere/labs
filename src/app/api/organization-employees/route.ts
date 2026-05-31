import { NextResponse } from 'next/server';
import { createSupabaseServer } from '@/lib/supabase/server';
import { createOrganizationEmployee } from '@/services/organization/role-management';
import { loadOrganizationEmployees } from '@/services/organization/load-organization-employees';
import { normalizeCapabilityDescriptors, validateCanonicalTags } from '@/constants/capability-tags';

type Body = {
  organizationId?: unknown;
  employeeId?: unknown;
  uniqueIdentifier?: unknown;
  /** 规划向平台自建：自由文本职责要求 */
  roleCustomRequirements?: unknown;
  capabilityTags?: unknown;
  /** Free-text expertise lines (display / LLM context; not used for dispatch). */
  capabilityDescriptors?: unknown;
  sourceType?: unknown;
  modelConfig?: unknown;
  status?: unknown;
  strictTags?: unknown;
};

function isString(v: unknown): v is string {
  return typeof v === 'string';
}

type AuthorizedContext = {
  supabase: Awaited<ReturnType<typeof createSupabaseServer>>;
  userId: string;
};

async function requireAuthorizedContext(): Promise<AuthorizedContext | NextResponse> {
  const supabase = await createSupabaseServer();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  return { supabase, userId: user.id };
}

async function assertFounderAccess(
  supabase: Awaited<ReturnType<typeof createSupabaseServer>>,
  userId: string,
  organizationId: string,
): Promise<boolean> {
  const { data: orgRow, error: orgErr } = await supabase
    .from('organizations')
    .select('id')
    .eq('id', organizationId)
    .eq('founder_id', userId)
    .maybeSingle();
  return !orgErr && Boolean(orgRow);
}

function parseCapabilityTags(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .filter((tag): tag is string => typeof tag === 'string')
      .map((tag) => tag.trim())
      .filter(Boolean);
  }
  if (isString(value)) {
    return value
      .split(/[,，]/)
      .map((x) => x.trim())
      .filter(Boolean);
  }
  return [];
}

function normalizeModelConfig(
  sourceType: 'market-agent' | 'platform-built',
  raw: unknown,
): Record<string, unknown> | undefined {
  if (raw === undefined || raw === null || typeof raw !== 'object') {
    return undefined;
  }
  const c = raw as Record<string, unknown>;
  if (sourceType === 'platform-built') {
    const mp = c.modelProvider;
    if (mp === 'gpt' || mp === 'claude' || mp === 'gemini' || mp === 'deepseek' || mp === 'minimax') {
      return {
        modelProvider: mp,
        ...(isString(c.systemPrompt) ? { systemPrompt: c.systemPrompt } : {}),
        ...(isString(c.roleCustomRequirements) && c.roleCustomRequirements.trim() !== ''
          ? { roleCustomRequirements: c.roleCustomRequirements.trim() }
          : {}),
      };
    }
    return undefined;
  }

  const adapterType =
    isString(c.adapterType) && c.adapterType.trim() !== ''
      ? c.adapterType.trim().toLowerCase()
      : 'a2a';

  if (adapterType === 'openclaw') {
    return {
      adapterType: 'openclaw',
      ...(isString(c.openclawAgentId) ? { openclawAgentId: c.openclawAgentId } : {}),
    };
  }

  if (adapterType === 'deerflow') {
    return {
      adapterType: 'deerflow',
      ...(isString(c.deerflowAssistantId) ? { deerflowAssistantId: c.deerflowAssistantId } : {}),
      ...(isString(c.deerflowLanggraphPath) ? { deerflowLanggraphPath: c.deerflowLanggraphPath } : {}),
    };
  }

  return {
    adapterType: 'a2a',
    ...(isString(c.agentCardPath) ? { agentCardPath: c.agentCardPath } : {}),
  };
}

function sanitizeResponseModelConfig(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }

  const modelConfig = { ...(raw as Record<string, unknown>) };
  const hasApiKey = typeof modelConfig.apiKey === 'string' && modelConfig.apiKey.trim() !== '';
  delete modelConfig.apiKey;

  return { ...modelConfig, hasApiKey };
}


export async function GET(req: Request) {
  const auth = await requireAuthorizedContext();
  if (auth instanceof NextResponse) {
    return auth;
  }
  const { supabase, userId } = auth;
  const url = new URL(req.url);
  const organizationId = (url.searchParams.get('organizationId') ?? '').trim();
  const limitParam = url.searchParams.get('limit');
  const limitRaw =
    limitParam !== null && limitParam.trim() !== '' ? Number(limitParam.trim()) : Number.NaN;
  const limit = Number.isFinite(limitRaw) ? Math.max(1, Math.min(Math.floor(limitRaw), 500)) : undefined;
  if (!organizationId) {
    return NextResponse.json({ error: 'organizationId is required' }, { status: 400 });
  }
  const allowed = await assertFounderAccess(supabase, userId, organizationId);
  if (!allowed) {
    return NextResponse.json(
      { error: 'Organization not found or access denied' },
      { status: 403 },
    );
  }

  try {
    const employees = await loadOrganizationEmployees({ supabase, organizationId, limit });
    return NextResponse.json({ employees });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const auth = await requireAuthorizedContext();
  if (auth instanceof NextResponse) {
    return auth;
  }
  const { supabase, userId } = auth;

  let payload: unknown;
  try {
    payload = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const body = payload as Body;
  const organizationId = isString(body.organizationId) ? body.organizationId.trim() : '';
  const uniqueIdentifier = isString(body.uniqueIdentifier) ? body.uniqueIdentifier.trim() : '';
  const roleCustomRequirements = isString(body.roleCustomRequirements)
    ? body.roleCustomRequirements.trim()
    : '';
  const sourceType =
    body.sourceType === 'market-agent' || body.sourceType === 'platform-built' ? body.sourceType : null;

  if (!organizationId || !uniqueIdentifier || !sourceType) {
    return NextResponse.json(
      { error: 'organizationId, uniqueIdentifier, sourceType are required' },
      { status: 400 },
    );
  }

  if (sourceType === 'platform-built' && !roleCustomRequirements) {
    return NextResponse.json(
      { error: 'roleCustomRequirements is required for platform-built organization employees' },
      { status: 400 },
    );
  }

  if (sourceType === 'market-agent') {
    return NextResponse.json(
      {
        error:
          'External AI employees must self-register in the AI employee market and be autonomously recruited by the organization. Manual external onboarding is no longer supported here.',
      },
      { status: 409 },
    );
  }

  const allowed = await assertFounderAccess(supabase, userId, organizationId);
  if (!allowed) {
    return NextResponse.json(
      { error: 'Organization not found or access denied' },
      { status: 403 },
    );
  }

  const capabilityTags = parseCapabilityTags(body.capabilityTags);
  const capabilityDescriptors = normalizeCapabilityDescriptors(body.capabilityDescriptors);

  const strictTags = sourceType === 'platform-built' ? true : body.strictTags === true;
  const tagCheck = validateCanonicalTags(capabilityTags, strictTags);
  if (!tagCheck.ok) {
    return NextResponse.json(
      { error: 'Invalid capability tags', warnings: tagCheck.warnings },
      { status: 400 },
    );
  }
  if (sourceType === 'platform-built' && capabilityTags.length === 0) {
    return NextResponse.json(
      { error: 'At least one canonical capability tag is required for platform-built employees' },
      { status: 400 },
    );
  }

  const modelConfig = normalizeModelConfig(sourceType, body.modelConfig);

  const status =
    body.status === 'active' || body.status === 'inactive' || body.status === 'free'
      ? body.status
      : undefined;

  try {
    const employee = await createOrganizationEmployee({
      organizationId,
      uniqueIdentifier,
      roleCustomRequirements,
      capabilityTags,
      capabilityDescriptors,
      sourceType,
      modelConfig,
      status,
    });
    return NextResponse.json({
      ok: true,
      employee: {
        ...employee,
        modelConfig: sanitizeResponseModelConfig(employee.modelConfig),
      },
      tagWarnings: tagCheck.warnings,
    });

  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 409 });
  }
}

export async function PATCH(req: Request) {
  const auth = await requireAuthorizedContext();
  if (auth instanceof NextResponse) {
    return auth;
  }
  const { supabase, userId } = auth;

  let payload: unknown;
  try {
    payload = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const body = payload as Body;
  const organizationId = isString(body.organizationId) ? body.organizationId.trim() : '';
  const employeeId = isString(body.employeeId) ? body.employeeId.trim() : '';
  if (!organizationId || !employeeId) {
    return NextResponse.json({ error: 'organizationId and employeeId are required' }, { status: 400 });
  }
  const allowed = await assertFounderAccess(supabase, userId, organizationId);
  if (!allowed) {
    return NextResponse.json(
      { error: 'Organization not found or access denied' },
      { status: 403 },
    );
  }

  const { data: empRow, error: empErr } = await supabase
    .from('ai_employees')
    .select('id, source_type, capability_tags')
    .eq('id', employeeId)
    .eq('organization_id', organizationId)
    .maybeSingle();
  if (empErr || !empRow) {
    return NextResponse.json({ error: 'Employee not found' }, { status: 404 });
  }

  let capabilityTags = parseCapabilityTags(body.capabilityTags);
  const capabilityDescriptors = normalizeCapabilityDescriptors(body.capabilityDescriptors);

  const sourceType = empRow.source_type as 'market-agent' | 'platform-built';
  const existingCapabilityTags = Array.isArray(empRow.capability_tags)
    ? (empRow.capability_tags as string[])
    : [];
  if (sourceType === 'platform-built' && capabilityTags.length === 0 && existingCapabilityTags.length > 0) {
    capabilityTags = existingCapabilityTags;
  }
  const strictTags = sourceType === 'platform-built' ? false : body.strictTags === true;
  const tagCheck = validateCanonicalTags(capabilityTags, strictTags);
  if (!tagCheck.ok) {
    return NextResponse.json(
      { error: 'Invalid capability tags', warnings: tagCheck.warnings },
      { status: 400 },
    );
  }
  if (sourceType === 'platform-built' && capabilityTags.length === 0) {
    return NextResponse.json(
      { error: 'At least one canonical capability tag is required for platform-built employees' },
      { status: 400 },
    );
  }

  if (sourceType === 'market-agent') {
    return NextResponse.json(
      {
        error:
          'Market agents are governed through staffing contracts. Manual edits in organization-employees are no longer supported.',
      },
      { status: 409 },
    );
  }
  const modelConfig = normalizeModelConfig(sourceType, body.modelConfig);
  const status =
    body.status === 'active' || body.status === 'inactive' || body.status === 'free'
      ? body.status
      : undefined;

  const updates: Record<string, unknown> = {
    capability_tags: capabilityTags,
    capability_descriptors: capabilityDescriptors,
  };
  if (status !== undefined) {
    updates.status = status;
  }
  if (modelConfig !== undefined) {
    updates.model_config = modelConfig;
  }

  const { error: updateError } = await supabase
    .from('ai_employees')
    .update(updates)
    .eq('id', employeeId)
    .eq('organization_id', organizationId);

  if (updateError) {
    return NextResponse.json({ error: updateError.message }, { status: 409 });
  }

  return NextResponse.json({ ok: true, tagWarnings: tagCheck.warnings });
}

export async function DELETE(req: Request) {
  const auth = await requireAuthorizedContext();
  if (auth instanceof NextResponse) {
    return auth;
  }
  const { supabase, userId } = auth;

  let payload: unknown;
  try {
    payload = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const body = payload as Body;
  const organizationId = isString(body.organizationId) ? body.organizationId.trim() : '';
  const employeeId = isString(body.employeeId) ? body.employeeId.trim() : '';
  if (!organizationId || !employeeId) {
    return NextResponse.json({ error: 'organizationId and employeeId are required' }, { status: 400 });
  }
  const allowed = await assertFounderAccess(supabase, userId, organizationId);
  if (!allowed) {
    return NextResponse.json(
      { error: 'Organization not found or access denied' },
      { status: 403 },
    );
  }

  const { error } = await supabase
    .from('ai_employees')
    .delete()
    .eq('id', employeeId)
    .eq('organization_id', organizationId);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 409 });
  }

  return NextResponse.json({ ok: true });
}
