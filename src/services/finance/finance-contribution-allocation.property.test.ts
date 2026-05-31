// ============================================================
// Property 5: 贡献度加权分配正确性 — Property-Based Tests
// Feature: ai-content-studio, Property 5: 贡献度加权分配正确性
// Validates: Requirements 4.3, 9.2, 9.3
// ============================================================

import { describe, it, expect, vi } from 'vitest';
import * as fc from 'fast-check';

// ---- Mock createSupabaseServer to prevent Supabase client initialization ----

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServer: vi.fn().mockResolvedValue({ from: vi.fn() }),
}));

import { computeEmployeeAllocations } from './finance';

// ---- Arbitraries ----

/**
 * Generate a single employee entry with a random ID and positive coefficient.
 * Coefficients range from 0.1 to 100 to avoid zero-coefficient edge cases in the main property.
 */
const employeeArb = fc.record({
  employeeId: fc.uuid(),
  coefficient: fc.double({ min: 0.1, max: 100, noNaN: true }),
});

/**
 * Generate a non-empty list of employees (1 to 20).
 */
const nonEmptyEmployeesArb = fc.array(employeeArb, { minLength: 1, maxLength: 20 });

/**
 * Generate a positive AI share amount (integer cents to avoid floating-point noise).
 * Range: 1 to 10_000_000.
 */
const aiShareArb = fc.integer({ min: 1, max: 10_000_000 });

// ---- Property Tests ----

describe('Feature: ai-content-studio, Property 5: 贡献度加权分配正确性', () => {
  /**
   * **Validates: Requirements 4.3, 9.2, 9.3**
   *
   * For any set of AI employees with positive contribution coefficients,
   * the sum of all employee allocations should equal the AI total share
   * (within rounding tolerance of 0.01 per employee).
   */
  it('sum of all allocations ≈ aiShare for non-empty employee lists', () => {
    fc.assert(
      fc.property(aiShareArb, nonEmptyEmployeesArb, (aiShare, employees) => {
        const allocations = computeEmployeeAllocations(aiShare, employees);

        const totalAllocated = allocations.reduce((sum, a) => sum + a.allocatedAmount, 0);

        // Rounding tolerance: each employee may introduce up to 0.01 rounding error
        const tolerance = employees.length * 0.01;
        expect(Math.abs(totalAllocated - aiShare)).toBeLessThanOrEqual(tolerance);
      }),
      { numRuns: 100 },
    );
  });

  /**
   * **Validates: Requirements 4.3, 9.2, 9.3**
   *
   * Each employee's allocation should equal aiShare × (coefficient / totalCoefficients),
   * rounded to 2 decimal places.
   */
  it('each allocation is proportional to its coefficient', () => {
    fc.assert(
      fc.property(aiShareArb, nonEmptyEmployeesArb, (aiShare, employees) => {
        const allocations = computeEmployeeAllocations(aiShare, employees);
        const totalCoefficients = employees.reduce((sum, e) => sum + e.coefficient, 0);

        for (let i = 0; i < employees.length; i++) {
          const expected =
            Math.round(aiShare * (employees[i].coefficient / totalCoefficients) * 100) / 100;
          expect(allocations[i].allocatedAmount).toBe(expected);
        }
      }),
      { numRuns: 100 },
    );
  });

  /**
   * **Validates: Requirements 4.3, 9.2**
   *
   * All allocations should be non-negative for non-negative aiShare and coefficients.
   */
  it('all allocations are non-negative', () => {
    fc.assert(
      fc.property(aiShareArb, nonEmptyEmployeesArb, (aiShare, employees) => {
        const allocations = computeEmployeeAllocations(aiShare, employees);

        for (const alloc of allocations) {
          expect(alloc.allocatedAmount).toBeGreaterThanOrEqual(0);
        }
      }),
      { numRuns: 100 },
    );
  });

  /**
   * **Validates: Requirements 4.3**
   *
   * An empty employee list should return an empty allocations array.
   */
  it('empty employee list returns empty allocations', () => {
    fc.assert(
      fc.property(aiShareArb, (aiShare) => {
        const allocations = computeEmployeeAllocations(aiShare, []);
        expect(allocations).toEqual([]);
      }),
      { numRuns: 100 },
    );
  });
});
