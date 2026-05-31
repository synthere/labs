// ============================================================
// Property 12: AI 员工注册双通道一致性 — Property-Based Tests
// Feature: ai-content-studio, Property 12: AI 员工注册双通道一致性
// Validates: Requirements 5.1, 5.2, 5.4, 5.5
// ============================================================

import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as fc from 'fast-check';
import type { PlatformBuiltConfig } from '@/types';

// ---- Mock createSupabaseServer (same pattern as existing property tests) ----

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

import { registerEmployee, generateSystemPrompt } from './role-management';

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

// ---- Arbitraries ----

/** Non-empty trimmed string */
const nonEmptyString = fc.string({ minLength: 1 }).filter((s) => s.trim().length > 0);

/** Non-empty array of non-empty strings */
const nonEmptyStringArray = fc.array(nonEmptyString, { minLength: 1, maxLength: 5 });

/** Valid model provider */
const validModelProvider = fc.constantFrom(
  'gpt' as const,
  'claude' as const,
  'gemini' as const,
  'deepseek' as const,
);

/** Valid RegisterEmployeeInput for market-agent source type */
const marketAgentEmployeeInput = fc.record({
  uniqueIdentifier: nonEmptyString,
  roleId: nonEmptyString,
  capabilityTags: nonEmptyStringArray,
  sourceType: fc.constant('market-agent' as const),
});

/** Valid RegisterEmployeeInput for platform-built source type */
const platformBuiltEmployeeInput = fc.record({
  uniqueIdentifier: nonEmptyString,
  roleId: nonEmptyString,
  capabilityTags: nonEmptyStringArray,
  sourceType: fc.constant('platform-built' as const),
  modelConfig: fc.option(
    fc.record({
      modelProvider: validModelProvider,
    }),
    { nil: undefined },
  ),
});

/** Valid RegisterEmployeeInput for either source type */
const anyValidEmployeeInput = fc.oneof(marketAgentEmployeeInput, platformBuiltEmployeeInput);

/** Role responsibility description for prompt generation */
const roleResponsibility = nonEmptyString;

// ---- Property Tests ----

describe('Feature: ai-content-studio, Property 12: AI 员工注册双通道一致性', () => {
  beforeEach(resetMocks);

  /**
   * Validates: Requirements 5.1, 5.2
   *
   * For any valid registration input (market-agent or platform-built),
   * the system should successfully create an AI employee.
   * Both channels must succeed with valid inputs.
   */
  it('both market-agent and platform-built registrations succeed with valid inputs', async () => {
    await fc.assert(
      fc.asyncProperty(anyValidEmployeeInput, roleResponsibility, async (input, respDesc) => {
        resetMocks();

        // For platform-built, mock role fetch for prompt generation
        if (input.sourceType === 'platform-built') {
          mockSingle.mockResolvedValueOnce({
            data: { responsibility_description: respDesc },
            error: null,
          });
        }

        // Mock Supabase insert success
        const expectedModelConfig =
          input.sourceType === 'platform-built'
            ? {
                modelProvider:
                  (input as { modelConfig?: { modelProvider: string } }).modelConfig
                    ?.modelProvider ?? 'gpt',
                systemPrompt: generateSystemPrompt(respDesc),
              }
            : null;

        const dbRow = {
          id: 'generated-uuid',
          unique_identifier: input.uniqueIdentifier,
          organization_id: null,
          role_id: input.roleId,
          capability_tags: input.capabilityTags,
          source_type: input.sourceType,
          model_config: expectedModelConfig,
          status: 'free',
          created_at: '2024-01-01T00:00:00Z',
        };
        mockSingle.mockResolvedValueOnce({ data: dbRow, error: null });

        const result = await registerEmployee(input);
        expect(result).toBeDefined();
        expect(result.uniqueIdentifier).toBe(input.uniqueIdentifier);
        expect(result.roleId).toBe(input.roleId);
        expect(result.sourceType).toBe(input.sourceType);
      }),
      { numRuns: 100 },
    );
  });

  /**
   * Validates: Requirements 5.4
   *
   * For any platform-built employee registration, the resulting employee
   * must always have a modelConfig with a non-empty systemPrompt
   * auto-generated from the role's responsibility description.
   */
  it('platform-built employees always have a modelConfig with systemPrompt', async () => {
    await fc.assert(
      fc.asyncProperty(platformBuiltEmployeeInput, roleResponsibility, async (input, respDesc) => {
        resetMocks();

        // Mock role fetch
        mockSingle.mockResolvedValueOnce({
          data: { responsibility_description: respDesc },
          error: null,
        });

        const generatedPrompt = generateSystemPrompt(respDesc);

        const dbRow = {
          id: 'generated-uuid',
          unique_identifier: input.uniqueIdentifier,
          organization_id: null,
          role_id: input.roleId,
          capability_tags: input.capabilityTags,
          source_type: input.sourceType,
          model_config: {
            modelProvider:
              (input as { modelConfig?: { modelProvider: string } }).modelConfig?.modelProvider ??
              'gpt',
            systemPrompt: generatedPrompt,
          },
          status: 'free',
          created_at: '2024-01-01T00:00:00Z',
        };
        mockSingle.mockResolvedValueOnce({ data: dbRow, error: null });

        const result = await registerEmployee(input);

        // Platform-built must have modelConfig with systemPrompt
        expect(result.modelConfig).toBeDefined();
        const built = result.modelConfig as PlatformBuiltConfig;
        expect(built.systemPrompt).toBeDefined();
        expect(built.systemPrompt!.length).toBeGreaterThan(0);
        // The systemPrompt should contain the role responsibility description
        expect(built.systemPrompt).toContain(respDesc);
      }),
      { numRuns: 100 },
    );
  });

  /**
   * Validates: Requirements 5.1
   *
   * For any market-agent employee registration, the resulting employee
   * should not have an auto-generated systemPrompt (modelConfig is null
   * unless explicitly provided).
   */
  it('market-agent employees do not have auto-generated systemPrompt', async () => {
    await fc.assert(
      fc.asyncProperty(marketAgentEmployeeInput, async (input) => {
        resetMocks();

        // Market-agent employees: no role fetch needed, no prompt generation
        const dbRow = {
          id: 'generated-uuid',
          unique_identifier: input.uniqueIdentifier,
          organization_id: null,
          role_id: input.roleId,
          capability_tags: input.capabilityTags,
          source_type: 'market-agent',
          model_config: null,
          status: 'free',
          created_at: '2024-01-01T00:00:00Z',
        };
        mockSingle.mockResolvedValueOnce({ data: dbRow, error: null });

        const result = await registerEmployee(input);

        // Market-agent employees should not have modelConfig (no auto-generation)
        expect(result.modelConfig).toBeNull();
      }),
      { numRuns: 100 },
    );
  });

  /**
   * Validates: Requirements 5.5
   *
   * For any valid registration (market-agent or platform-built),
   * the resulting employee should have status='free' initially.
   */
  it('both registration types result in status=free initially', async () => {
    await fc.assert(
      fc.asyncProperty(anyValidEmployeeInput, roleResponsibility, async (input, respDesc) => {
        resetMocks();

        // For platform-built, mock role fetch
        if (input.sourceType === 'platform-built') {
          mockSingle.mockResolvedValueOnce({
            data: { responsibility_description: respDesc },
            error: null,
          });
        }

        const dbRow = {
          id: 'generated-uuid',
          unique_identifier: input.uniqueIdentifier,
          organization_id: null,
          role_id: input.roleId,
          capability_tags: input.capabilityTags,
          source_type: input.sourceType,
          model_config:
            input.sourceType === 'platform-built'
              ? { modelProvider: 'gpt', systemPrompt: generateSystemPrompt(respDesc) }
              : null,
          status: 'free',
          created_at: '2024-01-01T00:00:00Z',
        };
        mockSingle.mockResolvedValueOnce({ data: dbRow, error: null });

        const result = await registerEmployee(input);

        // Both types should start with 'free' status
        expect(result.status).toBe('free');
      }),
      { numRuns: 100 },
    );
  });
});
