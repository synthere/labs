// ============================================================
// Property 4: 分红比例数学一致性 — Property-Based Tests
// Feature: ai-content-studio, Property 4: 分红比例数学一致性
// Validates: Requirements 4.2, 4.7
// ============================================================

import { describe, it, expect, vi } from 'vitest';
import * as fc from 'fast-check';

// ---- Mock createSupabaseServer to prevent Supabase client initialization ----

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServer: vi.fn().mockResolvedValue({ from: vi.fn() }),
}));

import { validateDistributionRatio, computeDistributionShares } from './finance';
import type { DistributionRatio } from '@/types';

// ---- Arbitraries ----

/**
 * Generate a valid DistributionRatio where humanFounderPercent + aiEmployeePercent = 100.
 * humanFounderPercent is an integer in [0, 100].
 */
const validRatio: fc.Arbitrary<DistributionRatio> = fc
  .integer({ min: 0, max: 100 })
  .map((humanPercent) => ({
    humanFounderPercent: humanPercent,
    aiEmployeePercent: 100 - humanPercent,
  }));

/**
 * Generate a positive revenue amount (integer cents to avoid floating-point issues).
 * Range: 1 to 10_000_000 (representing $0.01 to $100,000.00 in cents-like values).
 */
const positiveAmount = fc.integer({ min: 1, max: 10_000_000 });

/**
 * Generate an invalid DistributionRatio where the sum ≠ 100.
 */
const invalidRatio: fc.Arbitrary<DistributionRatio> = fc
  .tuple(fc.integer({ min: 0, max: 200 }), fc.integer({ min: 0, max: 200 }))
  .filter(([a, b]) => a + b !== 100)
  .map(([a, b]) => ({
    humanFounderPercent: a,
    aiEmployeePercent: b,
  }));

// ---- Property Tests ----

describe('Feature: ai-content-studio, Property 4: 分红比例数学一致性', () => {
  /**
   * Validates: Requirements 4.2
   *
   * For any revenue amount R and valid distribution ratio (humanPercent + aiPercent = 100),
   * humanShare should equal Math.round(R * humanPercent) / 100,
   * aiShare should equal Math.round(R * aiPercent) / 100,
   * and humanShare + aiShare should be within rounding tolerance of R.
   */
  it('humanShare + aiShare ≈ totalAmount for valid ratios', () => {
    fc.assert(
      fc.property(positiveAmount, validRatio, (amount, ratio) => {
        const { humanShare, aiShare } = computeDistributionShares(amount, ratio);

        // Each share should match the formula
        const expectedHuman = Math.round(amount * ratio.humanFounderPercent) / 100;
        const expectedAi = Math.round(amount * ratio.aiEmployeePercent) / 100;
        expect(humanShare).toBe(expectedHuman);
        expect(aiShare).toBe(expectedAi);

        // The sum should be within rounding tolerance (at most 0.01 off)
        expect(Math.abs(humanShare + aiShare - amount)).toBeLessThanOrEqual(0.01);
      }),
      { numRuns: 100 },
    );
  });

  /**
   * Validates: Requirements 4.7
   *
   * If the configured distribution ratio percentages do not sum to 100%,
   * validateDistributionRatio should return validation errors.
   */
  it('rejects ratios where humanPercent + aiPercent ≠ 100', () => {
    fc.assert(
      fc.property(invalidRatio, (ratio) => {
        const errors = validateDistributionRatio(ratio);
        expect(errors.length).toBeGreaterThan(0);
        expect(errors.some((e) => e.includes('must equal 100'))).toBe(true);
      }),
      { numRuns: 100 },
    );
  });

  /**
   * Validates: Requirements 4.2
   *
   * For any valid ratio (sum = 100), validateDistributionRatio should return no errors.
   */
  it('accepts ratios where humanPercent + aiPercent = 100', () => {
    fc.assert(
      fc.property(validRatio, (ratio) => {
        const errors = validateDistributionRatio(ratio);
        expect(errors).toEqual([]);
      }),
      { numRuns: 100 },
    );
  });

  /**
   * Validates: Requirements 4.2
   *
   * For any valid ratio, both shares should be non-negative.
   */
  it('shares are non-negative for valid ratios and positive amounts', () => {
    fc.assert(
      fc.property(positiveAmount, validRatio, (amount, ratio) => {
        const { humanShare, aiShare } = computeDistributionShares(amount, ratio);
        expect(humanShare).toBeGreaterThanOrEqual(0);
        expect(aiShare).toBeGreaterThanOrEqual(0);
      }),
      { numRuns: 100 },
    );
  });
});
