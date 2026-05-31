import { beforeEach, describe, expect, it, vi } from 'vitest';

const createSupabaseServerMock = vi.fn();
const createOrganizationEmployeeMock = vi.fn();

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServer: () => createSupabaseServerMock(),
}));

vi.mock('@/services/organization/role-management', () => ({
  createOrganizationEmployee: (...args: unknown[]) => createOrganizationEmployeeMock(...args),
}));

type TableMap = Record<string, unknown[]>;

function buildSupabaseMock(tables: TableMap) {
  const authUser = { id: 'u_1' };

  return {
    auth: {
      getUser: vi.fn().mockResolvedValue({
        data: { user: authUser },
        error: null,
      }),
    },
    from: (table: string) => {
      let rows = [...(tables[table] ?? [])];
      const builder = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn((field: string, value: unknown) => {
          rows = rows.filter((r) => (r as Record<string, unknown>)[field] === value);
          return builder;
        }),
        in: vi.fn((field: string, vals: unknown[]) => {
          const allowed = new Set(vals);
          rows = rows.filter((r) => allowed.has((r as Record<string, unknown>)[field]));
          return Promise.resolve({ data: rows, error: null });
        }),
        maybeSingle: vi.fn(async () => ({
          data: rows[0] ?? null,
          error: null,
        })),
        single: vi.fn(async () => ({
          data: rows[0] ?? null,
          error: null,
        })),
        order: vi.fn(async () => ({
          data: rows,
          error: null,
        })),
      };
      return builder;
    },
  };
}

describe('/api/organization-employees route', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('POST rejects manual external onboarding and points callers to the AI employee market', async () => {
    const supabase = buildSupabaseMock({
      organizations: [{ id: 'org_1', founder_id: 'u_1' }],
    });
    createSupabaseServerMock.mockResolvedValue(supabase);

    const { POST } = await import('@/app/api/organization-employees/route');
    const request = new Request('http://localhost/api/organization-employees', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        organizationId: 'org_1',
        uniqueIdentifier: 'openclaw_emp',
        roleId: 'role_1',
        sourceType: 'market-agent',
        capabilityTags: ['openclaw'],
        modelConfig: {
          adapterType: 'openclaw',
          openclawBaseUrl: 'https://openclaw.example.com',
          openclawAgentId: 'main',
          apiKey: 'secret',
          authHeader: 'Authorization',
          dropped: 'not-allowed',
        },
        status: 'active',
      }),
    });

    const resp = await POST(request);
    const json = (await resp.json()) as { error?: string };
    expect(resp.status).toBe(409);
    expect(json.error).toContain('self-register in the AI employee market');

    expect(createOrganizationEmployeeMock).not.toHaveBeenCalled();
  });

  it('GET sanitizes market-agent apiKey as hasApiKey flag', async () => {
    const supabase = buildSupabaseMock({
      organizations: [{ id: 'org_1', founder_id: 'u_1' }],
      ai_employees: [
        {
          id: 'emp_1',
          unique_identifier: 'df_emp',
          organization_id: 'org_1',
          role_id: 'role_1',
          status: 'active',
          source_type: 'market-agent',
          capability_tags: ['deerflow'],
          model_config: {
            adapterType: 'deerflow',
            deerflowBaseUrl: 'https://deerflow.example.com',
            apiKey: 'hidden',
            authHeader: 'Authorization',
          },
          created_at: new Date().toISOString(),
        },
      ],
      roles: [{ id: 'role_1', name: 'Writer' }],
    });
    createSupabaseServerMock.mockResolvedValue(supabase);

    const { GET } = await import('@/app/api/organization-employees/route');
    const request = new Request(
      'http://localhost/api/organization-employees?organizationId=org_1',
      { method: 'GET' },
    );
    const resp = await GET(request);
    expect(resp.status).toBe(200);
    const json = (await resp.json()) as {
      employees: Array<{ model_config: Record<string, unknown> }>;
    };
    expect(json.employees).toHaveLength(1);
    expect(json.employees[0].model_config.apiKey).toBeUndefined();
    expect(json.employees[0].model_config.hasApiKey).toBe(true);
    expect(json.employees[0].model_config.adapterType).toBe('deerflow');
  });

  it('POST platform-built passes normalized descriptors to createOrganizationEmployee', async () => {
    const supabase = buildSupabaseMock({
      organizations: [{ id: 'org_1', founder_id: 'u_1' }],
    });
    createSupabaseServerMock.mockResolvedValue(supabase);
    createOrganizationEmployeeMock.mockResolvedValue({
      id: 'emp_new',
      uniqueIdentifier: 'p-1',
      organizationId: 'org_1',
      capabilityTags: ['strategy', 'writing'],
      capabilityDescriptors: ['task planning'],
      sourceType: 'platform-built',
      status: 'active',
      createdAt: new Date(),
      modelConfig: { modelProvider: 'gpt' },
    });

    const { POST } = await import('@/app/api/organization-employees/route');
    const request = new Request('http://localhost/api/organization-employees', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        organizationId: 'org_1',
        uniqueIdentifier: 'p-1',
        roleCustomRequirements: 'Plan tasks',
        sourceType: 'platform-built',
        capabilityTags: ['strategy', 'writing'],
        capabilityDescriptors: ['task planning', '  task planning  '],
        modelConfig: { modelProvider: 'gpt' },
        status: 'active',
      }),
    });

    const resp = await POST(request);
    expect(resp.status).toBe(200);
    expect(createOrganizationEmployeeMock).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: 'org_1',
        uniqueIdentifier: 'p-1',
        capabilityTags: ['strategy', 'writing'],
        capabilityDescriptors: ['task planning'],
        sourceType: 'platform-built',
      }),
    );
  });

  it('POST platform-built rejects non-canonical capability tags', async () => {
    const supabase = buildSupabaseMock({
      organizations: [{ id: 'org_1', founder_id: 'u_1' }],
    });
    createSupabaseServerMock.mockResolvedValue(supabase);

    const { POST } = await import('@/app/api/organization-employees/route');
    const request = new Request('http://localhost/api/organization-employees', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        organizationId: 'org_1',
        uniqueIdentifier: 'p-1',
        roleCustomRequirements: 'Plan tasks',
        sourceType: 'platform-built',
        capabilityTags: ['strategy', 'not-a-real-tag'],
        status: 'active',
      }),
    });

    const resp = await POST(request);
    expect(resp.status).toBe(400);
    expect(createOrganizationEmployeeMock).not.toHaveBeenCalled();
  });
});
