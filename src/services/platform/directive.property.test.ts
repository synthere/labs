// ============================================================
// Property 23, 24 — Property-Based Tests
// Feature: ai-content-studio
// Validates: Requirements 7.2, 7.4
// ============================================================

import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as fc from 'fast-check';

// ---- Mock createSupabaseServer to prevent Supabase client initialization ----

const mockFrom = vi.hoisted(() => vi.fn());

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServer: vi.fn().mockResolvedValue({ from: mockFrom }),
}));

import { shouldAllEmployeesReceive, escalateDispute } from './directive-service';

// ---- Chain builder for mocking Supabase ----

function singleChain(data: unknown, error: unknown = null) {
  const chain: Record<string, unknown> = {};
  const self = () => chain;
  chain.select = vi.fn().mockImplementation(self);
  chain.insert = vi.fn().mockImplementation(self);
  chain.eq = vi.fn().mockImplementation(self);
  chain.order = vi.fn().mockImplementation(self);
  chain.single = vi.fn().mockReturnValue(Promise.resolve({ data, error }));
  chain.then = (res: (v: unknown) => void, rej?: (e: unknown) => void) =>
    Promise.resolve({ data, error }).then(res, rej);
  return chain;
}

// ---- Property 23 Tests ----

describe('Feature: ai-content-studio, Property 23: 指令全员分发', () => {
  /**
   * Property 23: 指令全员分发
   * **Validates: Requirements 7.4**
   *
   * For any organization-level directive issued by a human founder,
   * all AI employees in that organization should receive the directive.
   * shouldAllEmployeesReceive(directive) should always return true for org-level directives.
   */
  it('shouldAllEmployeesReceive returns true for any directive content', () => {
    fc.assert(
      fc.property(fc.string(), (content) => {
        const result = shouldAllEmployeesReceive({ content });
        expect(result).toBe(true);
      }),
      { numRuns: 100 },
    );
  });

  /**
   * **Validates: Requirements 7.4**
   *
   * Even with special characters, multi-line content, and varied lengths,
   * the directive should be distributed to all employees.
   */
  it('shouldAllEmployeesReceive returns true for varied content including special chars', () => {
    fc.assert(
      fc.property(
        fc.stringMatching(/^[\s\S]{0,200}$/),
        (content) => {
          const result = shouldAllEmployeesReceive({ content });
          expect(result).toBe(true);
        },
      ),
      { numRuns: 100 },
    );
  });
});

// ---- Property 24 Tests ----

describe('Feature: ai-content-studio, Property 24: 争议升级机制', () => {
  beforeEach(() => vi.clearAllMocks());

  /**
   * Property 24: 争议升级机制
   * **Validates: Requirements 7.2**
   *
   * Valid disputes (2+ employees, non-empty description, non-empty orgId)
   * should pass validation and be escalated to the human founder.
   */
  it('valid disputes with 2+ employees, non-empty description and orgId are accepted', () => {
    fc.assert(
      fc.asyncProperty(
        fc.string({ minLength: 1 }).filter((s) => s.trim().length > 0),
        fc.string({ minLength: 1 }).filter((s) => s.trim().length > 0),
        fc.array(fc.uuid(), { minLength: 2, maxLength: 10 }),
        async (orgId, description, employees) => {
          const dbRow = {
            id: 'disp-gen',
            organization_id: orgId,
            description,
            involved_employees: employees,
            status: 'pending',
            created_at: '2024-06-01T00:00:00Z',
          };
          mockFrom.mockReturnValueOnce(singleChain(dbRow));

          const result = await escalateDispute(orgId, description, employees);
          expect(result).toBeDefined();
          expect(result.status).toBe('pending');
          expect(result.organizationId).toBe(orgId);
          expect(result.description).toBe(description);
          expect(result.involvedEmployees).toEqual(employees);
        },
      ),
      { numRuns: 100 },
    );
  });

  /**
   * **Validates: Requirements 7.2**
   *
   * Disputes with fewer than 2 involved employees should be rejected.
   */
  it('disputes with fewer than 2 employees are rejected', () => {
    fc.assert(
      fc.asyncProperty(
        fc.string({ minLength: 1 }).filter((s) => s.trim().length > 0),
        fc.string({ minLength: 1 }).filter((s) => s.trim().length > 0),
        fc.array(fc.uuid(), { minLength: 0, maxLength: 1 }),
        async (orgId, description, employees) => {
          await expect(
            escalateDispute(orgId, description, employees),
          ).rejects.toThrow('at least 2 involved employees');
        },
      ),
      { numRuns: 100 },
    );
  });

  /**
   * **Validates: Requirements 7.2**
   *
   * Disputes with empty description should be rejected.
   */
  it('disputes with empty description are rejected', () => {
    fc.assert(
      fc.asyncProperty(
        fc.string({ minLength: 1 }).filter((s) => s.trim().length > 0),
        fc.constantFrom('', '   ', '\t', '\n'),
        fc.array(fc.uuid(), { minLength: 2, maxLength: 5 }),
        async (orgId, description, employees) => {
          await expect(
            escalateDispute(orgId, description, employees),
          ).rejects.toThrow('disputeDescription is required');
        },
      ),
      { numRuns: 100 },
    );
  });

  /**
   * **Validates: Requirements 7.2**
   *
   * Disputes with empty orgId should be rejected.
   */
  it('disputes with empty orgId are rejected', () => {
    fc.assert(
      fc.asyncProperty(
        fc.constantFrom('', '   ', '\t', '\n'),
        fc.string({ minLength: 1 }).filter((s) => s.trim().length > 0),
        fc.array(fc.uuid(), { minLength: 2, maxLength: 5 }),
        async (orgId, description, employees) => {
          await expect(
            escalateDispute(orgId, description, employees),
          ).rejects.toThrow('organizationId is required');
        },
      ),
      { numRuns: 100 },
    );
  });
});
