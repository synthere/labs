// ============================================================
// RoleManagementService — Unit Tests
// Requirements: 1.1, 1.2, 1.5, 5.1, 5.2, 5.3, 5.5
// ============================================================

import { describe, it, expect, vi, beforeEach } from 'vitest';

// ---- Mock createSupabaseServer ----
// vi.hoisted ensures the variables are available when vi.mock factory runs

const { mockFrom, mockSelect, mockInsert, mockUpdate, mockEq, mockSingle, mockLimit } =
  vi.hoisted(() => {
    const mockSelect = vi.fn();
    const mockInsert = vi.fn();
    const mockUpdate = vi.fn();
    const mockEq = vi.fn();
    const mockSingle = vi.fn();
    const mockLimit = vi.fn();

    const chain: Record<string, ReturnType<typeof vi.fn>> = {
      select: mockSelect,
      insert: mockInsert,
      update: mockUpdate,
      eq: mockEq,
      single: mockSingle,
      limit: mockLimit,
    };
    for (const fn of Object.values(chain)) {
      fn.mockReturnValue(chain);
    }

    const mockFrom = vi.fn().mockReturnValue(chain);

    return { mockFrom, mockSelect, mockInsert, mockUpdate, mockEq, mockSingle, mockLimit };
  });

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServer: vi.fn().mockResolvedValue({ from: mockFrom }),
}));

import {
  createRole,
  getPresetRoles,
  registerEmployee,
  getEmployeesByOrganization,
  getEmployeeStatus,
  generateSystemPrompt,
  extractKeywords,
  validateTaskScope,
} from './role-management';

// ---- Helpers ----

function resetMocks() {
  vi.clearAllMocks();
  const chain: Record<string, ReturnType<typeof vi.fn>> = {
    select: mockSelect,
    insert: mockInsert,
    update: mockUpdate,
    eq: mockEq,
    single: mockSingle,
    limit: mockLimit,
  };
  for (const fn of Object.values(chain)) {
    fn.mockReturnValue(chain);
  }
  mockFrom.mockReturnValue(chain);
}

// ---- Tests ----

describe('RoleManagementService', () => {
  beforeEach(resetMocks);

  // ============================================================
  // createRole
  // ============================================================
  describe('createRole', () => {
    it('should reject when name is empty', async () => {
      await expect(
        createRole({
          name: '',
          responsibilityDescription: 'desc',
          capabilityRequirements: ['a'],
          isPreset: false,
        }),
      ).rejects.toThrow('name is required');
    });

    it('should reject when responsibilityDescription is empty', async () => {
      await expect(
        createRole({
          name: 'Role',
          responsibilityDescription: '  ',
          capabilityRequirements: ['a'],
          isPreset: false,
        }),
      ).rejects.toThrow('responsibilityDescription is required');
    });

    it('should reject when capabilityRequirements is empty array', async () => {
      await expect(
        createRole({
          name: 'Role',
          responsibilityDescription: 'desc',
          capabilityRequirements: [],
          isPreset: false,
        }),
      ).rejects.toThrow('capabilityRequirements must contain at least one item');
    });

    it('should insert into Supabase and return mapped Role on success', async () => {
      const dbRow = {
        id: 'uuid-1',
        name: 'Custom Role',
        responsibility_description: 'Do things',
        capability_requirements: ['skill-a'],
        is_preset: false,
        created_at: '2024-01-01T00:00:00Z',
      };
      mockSingle.mockResolvedValueOnce({ data: dbRow, error: null });

      const result = await createRole({
        name: 'Custom Role',
        responsibilityDescription: 'Do things',
        capabilityRequirements: ['skill-a'],
        isPreset: false,
      });

      expect(result).toEqual({
        id: 'uuid-1',
        name: 'Custom Role',
        responsibilityDescription: 'Do things',
        capabilityRequirements: ['skill-a'],
        isPreset: false,
        slug: null,
        roleKind: 'custom',
        createdAt: new Date('2024-01-01T00:00:00Z'),
      });
      expect(mockFrom).toHaveBeenCalledWith('roles');
      expect(mockInsert).toHaveBeenCalledWith({
        name: 'Custom Role',
        responsibility_description: 'Do things',
        capability_requirements: ['skill-a'],
        is_preset: false,
        role_kind: 'custom',
      });
    });

    it('should throw when Supabase returns an error', async () => {
      mockSingle.mockResolvedValueOnce({
        data: null,
        error: { message: 'db error' },
      });

      await expect(
        createRole({
          name: 'R',
          responsibilityDescription: 'D',
          capabilityRequirements: ['x'],
          isPreset: false,
        }),
      ).rejects.toThrow('Failed to create role: db error');
    });
  });

  // ============================================================
  // getPresetRoles
  // ============================================================
  describe('getPresetRoles', () => {
    it('should query roles with is_preset=true and return mapped results', async () => {
      const rows = [
        {
          id: 'r1',
          name: '策划AI',
          responsibility_description: 'plan',
          capability_requirements: ['a'],
          is_preset: true,
          created_at: '2024-01-01T00:00:00Z',
        },
      ];
      mockEq.mockResolvedValueOnce({ data: rows, error: null });

      const result = await getPresetRoles();

      expect(result).toHaveLength(1);
      expect(result[0].name).toBe('策划AI');
      expect(result[0].isPreset).toBe(true);
      expect(mockEq).toHaveBeenCalledWith('is_preset', true);
    });
  });

  // ============================================================
  // registerEmployee
  // ============================================================
  describe('registerEmployee', () => {
    it('should reject when uniqueIdentifier is missing', async () => {
      await expect(
        registerEmployee({
          uniqueIdentifier: '',
          capabilityTags: ['a'],
          sourceType: 'market-agent',
        }),
      ).rejects.toThrow('uniqueIdentifier is required');
    });

    it('should reject when capabilityTags is empty', async () => {
      await expect(
        registerEmployee({
          uniqueIdentifier: 'uid-1',
          capabilityTags: [],
          sourceType: 'market-agent',
        }),
      ).rejects.toThrow('capabilityTags must contain at least one item');
    });

    it('should register a market-agent employee without generating system prompt', async () => {
      const dbRow = {
        id: 'e1',
        unique_identifier: 'uid-1',
        organization_id: null,
        role_id: 'r1',
        capability_tags: ['tag'],
        capability_descriptors: [],
        source_type: 'market-agent',
        model_config: null,
        status: 'free',
        created_at: '2024-01-01T00:00:00Z',
      };
      mockSingle.mockResolvedValueOnce({ data: dbRow, error: null });

      const result = await registerEmployee({
        uniqueIdentifier: 'uid-1',
        capabilityTags: ['tag'],
        sourceType: 'market-agent',
      });

      expect(result.sourceType).toBe('market-agent');
      expect(result.modelConfig).toBeNull();
      expect(mockFrom).toHaveBeenCalledWith('ai_employees');
    });

    it('should auto-generate system prompt for platform-built employees', async () => {
      const dbRow = {
        id: 'e2',
        unique_identifier: 'uid-2',
        organization_id: null,
        role_id: 'r1',
        capability_tags: ['writing'],
        capability_descriptors: [],
        source_type: 'platform-built',
        model_config: {
          modelProvider: 'gpt',
          systemPrompt: generateSystemPrompt('Write articles'),
        },
        status: 'free',
        created_at: '2024-01-01T00:00:00Z',
      };
      mockSingle.mockResolvedValueOnce({ data: dbRow, error: null });

      const result = await registerEmployee({
        uniqueIdentifier: 'uid-2',
        capabilityTags: ['writing'],
        sourceType: 'platform-built',
      });

      expect(result.sourceType).toBe('platform-built');
      expect(
        (result.modelConfig as { systemPrompt?: string } | undefined)?.systemPrompt,
      ).toContain('Write articles');
      expect(mockFrom).toHaveBeenCalledWith('ai_employees');
    });
  });

  // ============================================================
  // getEmployeesByOrganization
  // ============================================================
  describe('getEmployeesByOrganization', () => {
    it('should query ai_employees by organization_id', async () => {
      const rows = [
        {
          id: 'e1',
          unique_identifier: 'uid-1',
          organization_id: 'org-1',
          role_id: 'r1',
          capability_tags: ['a'],
          capability_descriptors: [],
          source_type: 'market-agent',
          model_config: null,
          status: 'active',
          created_at: '2024-01-01T00:00:00Z',
        },
      ];
      mockEq.mockResolvedValueOnce({ data: rows, error: null });

      const result = await getEmployeesByOrganization('org-1');

      expect(result).toHaveLength(1);
      expect(result[0].organizationId).toBe('org-1');
      expect(result[0].capabilityDescriptors).toEqual([]);
      expect(mockEq).toHaveBeenCalledWith('organization_id', 'org-1');
    });
  });

  // ============================================================
  // getEmployeeStatus
  // ============================================================
  describe('getEmployeeStatus', () => {
    it('should return the status of an employee', async () => {
      mockSingle.mockResolvedValueOnce({
        data: { status: 'active' },
        error: null,
      });

      const status = await getEmployeeStatus('e1');

      expect(status).toBe('active');
      expect(mockEq).toHaveBeenCalledWith('id', 'e1');
    });

    it('should throw when employee not found', async () => {
      mockSingle.mockResolvedValueOnce({
        data: null,
        error: { message: 'not found' },
      });

      await expect(getEmployeeStatus('e-missing')).rejects.toThrow(
        'Failed to fetch employee status',
      );
    });
  });

  // ============================================================
  // generateSystemPrompt
  // ============================================================
  describe('generateSystemPrompt', () => {
    it('should include the responsibility description', () => {
      const prompt = generateSystemPrompt('Write articles about tech');
      expect(prompt).toContain('Write articles about tech');
      expect(prompt).toContain('AI employee');
    });
  });

  // ============================================================
  // extractKeywords
  // ============================================================
  describe('extractKeywords', () => {
    it('should split Chinese text on punctuation and function words, and generate bigrams', () => {
      const keywords = extractKeywords('负责内容选题策划，从科技新闻源中筛选候选话题');
      expect(keywords.length).toBeGreaterThan(0);
      // Should contain bigrams like 内容, 选题, 策划
      expect(keywords).toContain('内容');
      expect(keywords).toContain('选题');
      expect(keywords).toContain('策划');
    });

    it('should deduplicate keywords', () => {
      const keywords = extractKeywords('write write write');
      expect(keywords).toEqual(['write']);
    });

    it('should filter out single-character tokens', () => {
      const keywords = extractKeywords('a bb ccc');
      expect(keywords).not.toContain('a');
      expect(keywords).toContain('bb');
      expect(keywords).toContain('ccc');
    });

    it('should lowercase all keywords', () => {
      const keywords = extractKeywords('Write ARTICLES');
      expect(keywords).toContain('write');
      expect(keywords).toContain('articles');
    });
  });

  // ============================================================
  // validateTaskScope
  // ============================================================
  describe('validateTaskScope', () => {
    it('should return true when task text overlaps capability tag keywords', async () => {
      mockSingle.mockResolvedValueOnce({
        data: { capability_tags: ['writing', 'editing'], capability_descriptors: [] },
        error: null,
      });

      const result = await validateTaskScope(
        'e1',
        'We need help with writing and editing the newsletter',
      );
      expect(result).toBe(true);
    });

    it('should return false when task description does not match any keyword', async () => {
      mockSingle.mockResolvedValueOnce({
        data: { capability_tags: ['writing', 'editing'], capability_descriptors: [] },
        error: null,
      });

      const result = await validateTaskScope('e1', '请处理财务报表和分红计算');
      expect(result).toBe(false);
    });

    it('should throw when employee not found', async () => {
      mockSingle.mockResolvedValueOnce({
        data: null,
        error: { message: 'not found' },
      });

      await expect(validateTaskScope('bad-id', 'any task')).rejects.toThrow(
        'Failed to fetch employee',
      );
    });

    it('should match keywords from capability_descriptors', async () => {
      mockSingle.mockResolvedValueOnce({
        data: {
          capability_tags: ['writing'],
          capability_descriptors: ['infographic and visual design'],
        },
        error: null,
      });

      const result = await validateTaskScope('e1', 'Please design an infographic');
      expect(result).toBe(true);
    });
  });
});
