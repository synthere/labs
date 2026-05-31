// ============================================================
// Property 7: 角色范围执行约束 — Property-Based Tests
// Property 8: 跨角色任务路由正确性 — Property-Based Tests
// Feature: ai-content-studio
// Validates: Requirements 1.3, 1.4
// ============================================================

import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as fc from 'fast-check';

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

import { validateTaskScope, routeTaskToRole } from './role-management';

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

// ---- Domain-specific keyword pools ----

/**
 * Distinct domain keyword pools with long, unique keywords that do NOT
 * appear as substrings of keywords in other domains. This avoids false
 * positives from the extractKeywords substring matching logic.
 */
const DOMAIN_POOLS = {
  cooking: ['culinary', 'baking', 'gastronomy', 'pastry', 'sauteing', 'grilling'],
  astronomy: ['telescope', 'nebula', 'stellar', 'quasar', 'supernova', 'exoplanet'],
  music: ['melody', 'symphony', 'orchestral', 'harmonica', 'percussion', 'baritone'],
  medicine: ['diagnosis', 'surgical', 'pathology', 'oncology', 'cardiology', 'radiology'],
  oceanography: ['submarine', 'plankton', 'tidal', 'coral', 'seabed', 'oceanic'],
  geology: ['tectonic', 'volcanic', 'sedimentary', 'geothermal', 'mineralogy', 'seismic'],
};

const DOMAIN_KEYS = Object.keys(DOMAIN_POOLS) as (keyof typeof DOMAIN_POOLS)[];

// ---- Arbitraries ----

/** Pick a domain and 2-4 keywords from it */
const domainWithKeywords = fc
  .constantFrom(...DOMAIN_KEYS)
  .chain((domain) =>
    fc
      .shuffledSubarray(DOMAIN_POOLS[domain], { minLength: 2, maxLength: 4 })
      .map((keywords) => ({ domain, keywords })),
  );

/** Pick two DIFFERENT domains */
const twoDifferentDomains = fc
  .shuffledSubarray(DOMAIN_KEYS, { minLength: 2, maxLength: 2 })
  .map(([d1, d2]) => ({ domain1: d1, domain2: d2 }));

/** Generate a role name */
const roleName = fc.constantFrom(
  'Planner AI',
  'Writer AI',
  'Visual AI',
  'Publisher AI',
  'Analyst AI',
  'Editor AI',
);

/** Generate a UUID-like string */
const uuidStr = fc.uuid();

/** Generate an org ID */
const orgId = fc.uuid();

// ---- Property 7 Tests ----

describe('Feature: ai-content-studio, Property 7: 角色范围执行约束', () => {
  beforeEach(resetMocks);

  /**
   * Validates: Requirements 1.3
   *
   * For any AI employee and task, if the task description shares keywords
   * with the employee's role responsibility description / capability requirements,
   * validateTaskScope should return true (task is within scope).
   */
  it('tasks matching role keywords are allowed (within scope)', async () => {
    await fc.assert(
      fc.asyncProperty(
        uuidStr,
        uuidStr,
        domainWithKeywords,
        async (employeeId, roleId, { keywords }) => {
          resetMocks();

          // Use only domain-specific keywords — no filler words
          const responsibilityDesc = keywords.join(' ');
          const capabilityReqs = keywords.slice(0, 2);

          // Task description contains a shared keyword from the role
          const sharedKeyword = keywords[0];
          const taskDescription = `${sharedKeyword} ${keywords[1]}`;

          // Mock: fetch employee -> returns role_id
          mockSingle.mockResolvedValueOnce({
            data: { role_id: roleId },
            error: null,
          });

          // Mock: fetch role -> returns responsibility_description and capability_requirements
          mockSingle.mockResolvedValueOnce({
            data: {
              responsibility_description: responsibilityDesc,
              capability_requirements: capabilityReqs,
            },
            error: null,
          });

          const result = await validateTaskScope(employeeId, taskDescription);
          expect(result).toBe(true);
        },
      ),
      { numRuns: 100 },
    );
  });

  /**
   * Validates: Requirements 1.3
   *
   * For any AI employee and task, if the task description uses keywords
   * from a completely different domain than the role, validateTaskScope
   * should return false (task is out of scope).
   */
  it('tasks not matching role keywords are rejected (out of scope)', async () => {
    await fc.assert(
      fc.asyncProperty(
        uuidStr,
        uuidStr,
        twoDifferentDomains,
        async (employeeId, roleId, { domain1, domain2 }) => {
          resetMocks();

          const roleKeywords = DOMAIN_POOLS[domain1].slice(0, 3);
          const taskKeywords = DOMAIN_POOLS[domain2].slice(0, 2);

          // Use only domain-specific keywords — no filler words
          const responsibilityDesc = roleKeywords.join(' ');
          const capabilityReqs = roleKeywords;
          const taskDescription = taskKeywords.join(' ');

          // Mock: fetch employee -> returns role_id
          mockSingle.mockResolvedValueOnce({
            data: { role_id: roleId },
            error: null,
          });

          // Mock: fetch role
          mockSingle.mockResolvedValueOnce({
            data: {
              responsibility_description: responsibilityDesc,
              capability_requirements: capabilityReqs,
            },
            error: null,
          });

          const result = await validateTaskScope(employeeId, taskDescription);
          expect(result).toBe(false);
        },
      ),
      { numRuns: 100 },
    );
  });
});


// ---- Property 8 Tests ----

describe('Feature: ai-content-studio, Property 8: 跨角色任务路由正确性', () => {
  beforeEach(resetMocks);

  /**
   * Validates: Requirements 1.4
   *
   * For any cross-role assistance request, the system should route the
   * request to an employee in the SAME organization who holds the target role,
   * not to employees in other organizations.
   */
  it('routes task to an employee with the target role in the same org', async () => {
    await fc.assert(
      fc.asyncProperty(
        orgId,
        roleName,
        uuidStr,
        uuidStr,
        uuidStr,
        async (testOrgId, targetRole, targetRoleId, targetEmpId, targetEmpUniqueId) => {
          resetMocks();

          // Mock: find role by name -> returns role id
          mockSingle.mockResolvedValueOnce({
            data: { id: targetRoleId },
            error: null,
          });

          // Mock: find employee in org with that role -> returns one employee
          // Note: routeTaskToRole uses .select().eq().eq().limit(1) which returns an array
          mockLimit.mockResolvedValueOnce({
            data: [
              {
                id: targetEmpId,
                unique_identifier: targetEmpUniqueId,
                organization_id: testOrgId,
                role_id: targetRoleId,
                capability_tags: ['writing'],
                source_type: 'platform-built',
                model_config: null,
                status: 'active',
                created_at: '2024-01-01T00:00:00Z',
              },
            ],
            error: null,
          });

          const result = await routeTaskToRole(testOrgId, targetRole);

          expect(result).not.toBeNull();
          expect(result!.id).toBe(targetEmpId);
          expect(result!.organizationId).toBe(testOrgId);
          expect(result!.roleId).toBe(targetRoleId);
        },
      ),
      { numRuns: 100 },
    );
  });

  /**
   * Validates: Requirements 1.4
   *
   * When no employee in the organization holds the target role,
   * routeTaskToRole should return null.
   */
  it('returns null when no employee holds the target role in the org', async () => {
    await fc.assert(
      fc.asyncProperty(orgId, roleName, uuidStr, async (testOrgId, targetRole, targetRoleId) => {
        resetMocks();

        // Mock: find role by name -> returns role id
        mockSingle.mockResolvedValueOnce({
          data: { id: targetRoleId },
          error: null,
        });

        // Mock: no employee found in org with that role
        mockLimit.mockResolvedValueOnce({
          data: [],
          error: null,
        });

        const result = await routeTaskToRole(testOrgId, targetRole);
        expect(result).toBeNull();
      }),
      { numRuns: 100 },
    );
  });

  /**
   * Validates: Requirements 1.4
   *
   * When the target role name doesn't exist at all, routeTaskToRole
   * should return null.
   */
  it('returns null when the target role does not exist', async () => {
    await fc.assert(
      fc.asyncProperty(orgId, roleName, async (testOrgId, targetRole) => {
        resetMocks();

        // Mock: role not found
        mockSingle.mockResolvedValueOnce({
          data: null,
          error: { message: 'not found' },
        });

        const result = await routeTaskToRole(testOrgId, targetRole);
        expect(result).toBeNull();
      }),
      { numRuns: 100 },
    );
  });
});
