// ============================================================
// Property 3: 实体创建必填字段验证 — Property-Based Tests
// Feature: ai-content-studio, Property 3: 实体创建必填字段验证
// Validates: Requirements 1.2, 5.3
// ============================================================

import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as fc from 'fast-check';

// ---- Mock createSupabaseServer (same pattern as unit tests) ----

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

import { createRole, registerEmployee } from './role-management';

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

/** Valid sourceType */
const validSourceType = fc.constantFrom('market-agent' as const, 'platform-built' as const);

/** A complete valid CreateRoleInput */
const validCreateRoleInput = fc.record({
  name: nonEmptyString,
  responsibilityDescription: nonEmptyString,
  capabilityRequirements: nonEmptyStringArray,
  isPreset: fc.boolean(),
});

/** A complete valid RegisterEmployeeInput */
const validRegisterEmployeeInput = fc.record({
  uniqueIdentifier: nonEmptyString,
  roleId: nonEmptyString,
  capabilityTags: nonEmptyStringArray,
  sourceType: validSourceType,
});

/**
 * Given a valid CreateRoleInput, randomly remove one or more required fields
 * to produce an invalid input.
 */
const invalidCreateRoleInput = validCreateRoleInput.chain((valid) => {
  // Required fields that can be invalidated
  type FieldKey = 'name' | 'responsibilityDescription' | 'capabilityRequirements';
  const fields: FieldKey[] = ['name', 'responsibilityDescription', 'capabilityRequirements'];

  // Pick a non-empty subset of fields to invalidate
  return fc
    .subarray(fields, { minLength: 1 })
    .map((fieldsToRemove) => {
      const copy = { ...valid };
      for (const field of fieldsToRemove) {
        if (field === 'capabilityRequirements') {
          copy.capabilityRequirements = [];
        } else {
          (copy as Record<string, unknown>)[field] = '';
        }
      }
      return copy;
    });
});

/**
 * Given a valid RegisterEmployeeInput, randomly remove one or more required fields
 * to produce an invalid input.
 */
const invalidRegisterEmployeeInput = validRegisterEmployeeInput.chain((valid) => {
  type FieldKey = 'uniqueIdentifier' | 'capabilityTags' | 'sourceType';
  const fields: FieldKey[] = ['uniqueIdentifier', 'capabilityTags', 'sourceType'];

  return fc
    .subarray(fields, { minLength: 1 })
    .map((fieldsToRemove) => {
      const copy = { ...valid };
      for (const field of fieldsToRemove) {
        if (field === 'capabilityTags') {
          copy.capabilityTags = [];
        } else if (field === 'sourceType') {
          (copy as Record<string, unknown>).sourceType = 'invalid-type';
        } else {
          (copy as Record<string, unknown>)[field] = '';
        }
      }
      return copy;
    });
});

// ---- Property Tests ----

describe('Feature: ai-content-studio, Property 3: 实体创建必填字段验证', () => {
  beforeEach(resetMocks);

  /**
   * Validates: Requirements 1.2
   *
   * For any Role creation request missing required fields (name,
   * responsibilityDescription, or capabilityRequirements), the system
   * should reject creation with a "Validation failed:" error.
   */
  it('createRole rejects inputs with missing required fields', async () => {
    await fc.assert(
      fc.asyncProperty(invalidCreateRoleInput, async (input) => {
        await expect(createRole(input)).rejects.toThrow(/Validation failed:/);
      }),
      { numRuns: 100 },
    );
  });

  /**
   * Validates: Requirements 5.3
   *
   * For any AIEmployee registration request missing required fields
   * (uniqueIdentifier, capabilityTags, or invalid sourceType),
   * the system should reject registration with a "Validation failed:" error.
   */
  it('registerEmployee rejects inputs with missing required fields', async () => {
    await fc.assert(
      fc.asyncProperty(invalidRegisterEmployeeInput, async (input) => {
        await expect(
          registerEmployee(input as Parameters<typeof registerEmployee>[0]),
        ).rejects.toThrow(/Validation failed:/);
      }),
      { numRuns: 100 },
    );
  });

  /**
   * Validates: Requirements 1.2
   *
   * For any valid CreateRoleInput (all required fields present),
   * the system should successfully create the role (no validation error).
   */
  it('createRole accepts valid inputs with all required fields', async () => {
    await fc.assert(
      fc.asyncProperty(validCreateRoleInput, async (input) => {
        // Reset mock chain before each iteration
        resetMocks();

        // Mock Supabase to return success
        const dbRow = {
          id: 'generated-uuid',
          name: input.name,
          responsibility_description: input.responsibilityDescription,
          capability_requirements: input.capabilityRequirements,
          is_preset: input.isPreset,
          created_at: '2024-01-01T00:00:00Z',
        };
        mockSingle.mockResolvedValueOnce({ data: dbRow, error: null });

        const result = await createRole(input);
        expect(result).toBeDefined();
        expect(result.name).toBe(input.name);
        expect(result.responsibilityDescription).toBe(input.responsibilityDescription);
        expect(result.capabilityRequirements).toEqual(input.capabilityRequirements);
      }),
      { numRuns: 100 },
    );
  });

  /**
   * Validates: Requirements 5.3
   *
   * For any valid RegisterEmployeeInput (all required fields present),
   * the system should successfully register the employee (no validation error).
   */
  it('registerEmployee accepts valid inputs with all required fields', async () => {
    await fc.assert(
      fc.asyncProperty(validRegisterEmployeeInput, async (input) => {
        // Reset mock chain before each iteration
        resetMocks();

        // Mock Supabase insert success
        const dbRow = {
          id: 'generated-uuid',
          unique_identifier: input.uniqueIdentifier,
          organization_id: null,
          role_id: input.roleId,
          capability_tags: input.capabilityTags,
          capability_descriptors: [],
          source_type: input.sourceType,
          model_config: input.sourceType === 'platform-built'
            ? { modelProvider: 'gpt', systemPrompt: 'generated' }
            : null,
          status: 'free',
          created_at: '2024-01-01T00:00:00Z',
        };
        mockSingle.mockResolvedValueOnce({ data: dbRow, error: null });

        const result = await registerEmployee(input);
        expect(result).toBeDefined();
        expect(result.uniqueIdentifier).toBe(input.uniqueIdentifier);
        expect(result.sourceType).toBe(input.sourceType);
        expect(result.capabilityDescriptors).toEqual([]);
      }),
      { numRuns: 100 },
    );
  });
});
