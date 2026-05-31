// ============================================================
// Property 16, 17 — Property-Based Tests
// Feature: ai-content-studio
// Validates: Requirements 8.2, 8.4, 8.5
// ============================================================

import { describe, it, expect, vi } from 'vitest';
import * as fc from 'fast-check';

// ---- Mock createSupabaseServer to prevent Supabase client initialization ----

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServer: vi.fn().mockResolvedValue({ from: vi.fn() }),
}));

import {
  isSecondmentActive,
  shouldRevokeAccess,
  computeCollaborationShares,
} from './cross-org-collaboration';

import type { CollaborationAgreement } from '@/types/collaboration';

// ---- Arbitraries ----

/** Generate a random UUID-like string */
const uuidArb = fc.string({ minLength: 4, maxLength: 12 }).map((s) => `id-${s}`);

/** Generate a Date within a reasonable range */
const dateArb = fc
  .integer({ min: 1_600_000_000_000, max: 1_900_000_000_000 })
  .map((ms) => new Date(ms));

/** All valid agreement statuses */
const statusArb = fc.constantFrom<CollaborationAgreement['status']>(
  'pending',
  'active',
  'completed',
  'cancelled',
);

/** Generate a CollaborationAgreement with configurable status and date range */
function agreementArb(opts?: {
  status?: fc.Arbitrary<CollaborationAgreement['status']>;
  withEndDate?: boolean;
}): fc.Arbitrary<CollaborationAgreement> {
  const statusA = opts?.status ?? statusArb;
  const endDateStrategy =
    opts?.withEndDate === undefined
      ? fc.option(dateArb, { nil: undefined })
      : opts.withEndDate
        ? dateArb.map((d) => d as Date | undefined)
        : fc.constant(undefined as Date | undefined);

  return fc
    .tuple(uuidArb, uuidArb, uuidArb, uuidArb, dateArb, endDateStrategy, statusA, dateArb)
    .map(([id, reqOrg, lendOrg, empId, startDate, endDate, status, createdAt]) => ({
      id,
      requestingOrgId: reqOrg,
      lendingOrgId: lendOrg,
      borrowedEmployeeId: empId,
      startDate,
      endDate,
      revenueSharingRatio: { requestingOrg: 60, lendingOrg: 40 },
      status,
      createdAt,
    }));
}

/**
 * Generate a valid revenue sharing ratio where requestingOrg + lendingOrg = 100.
 * requestingOrg is an integer in [0, 100].
 */
const validRatioArb = fc.integer({ min: 0, max: 100 }).map((reqPct) => ({
  requestingOrg: reqPct,
  lendingOrg: 100 - reqPct,
}));

/** Positive revenue amount (integer to avoid floating-point issues) */
const positiveRevenueArb = fc.integer({ min: 1, max: 10_000_000 });

// ---- Property 16 Tests ----

describe('Feature: ai-content-studio, Property 16: 跨组织借调访问控制', () => {
  /**
   * **Validates: Requirements 8.2**
   *
   * For any active agreement where `now` is within [startDate, endDate],
   * isSecondmentActive should return true.
   */
  it('active agreement with now within [startDate, endDate] returns true', () => {
    fc.assert(
      fc.property(
        dateArb,
        fc.integer({ min: 1, max: 365 * 24 * 60 * 60 * 1000 }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        uuidArb,
        uuidArb,
        uuidArb,
        uuidArb,
        dateArb,
        (startDate, durationMs, fraction, id, reqOrg, lendOrg, empId, createdAt) => {
          const endDate = new Date(startDate.getTime() + durationMs);
          const now = new Date(
            startDate.getTime() + Math.floor(fraction * durationMs),
          );

          const agreement: CollaborationAgreement = {
            id,
            requestingOrgId: reqOrg,
            lendingOrgId: lendOrg,
            borrowedEmployeeId: empId,
            startDate,
            endDate,
            revenueSharingRatio: { requestingOrg: 60, lendingOrg: 40 },
            status: 'active',
            createdAt,
          };

          expect(isSecondmentActive(agreement, now)).toBe(true);
        },
      ),
      { numRuns: 100 },
    );
  });

  /**
   * **Validates: Requirements 8.2**
   *
   * For any non-active agreement (status != 'active'),
   * isSecondmentActive should return false regardless of dates.
   */
  it('non-active agreement always returns false for isSecondmentActive', () => {
    fc.assert(
      fc.property(
        agreementArb({
          status: fc.constantFrom<CollaborationAgreement['status']>(
            'pending',
            'completed',
            'cancelled',
          ),
        }),
        dateArb,
        (agreement, now) => {
          expect(isSecondmentActive(agreement, now)).toBe(false);
        },
      ),
      { numRuns: 100 },
    );
  });

  /**
   * **Validates: Requirements 8.2**
   *
   * For any active agreement where `now` is before startDate,
   * isSecondmentActive should return false.
   */
  it('active agreement with now before startDate returns false', () => {
    fc.assert(
      fc.property(
        dateArb,
        fc.integer({ min: 1, max: 365 * 24 * 60 * 60 * 1000 }),
        uuidArb,
        (startDate, offsetMs, id) => {
          const now = new Date(startDate.getTime() - offsetMs);
          const agreement: CollaborationAgreement = {
            id,
            requestingOrgId: 'org-a',
            lendingOrgId: 'org-b',
            borrowedEmployeeId: 'emp-1',
            startDate,
            endDate: new Date(startDate.getTime() + 30 * 24 * 60 * 60 * 1000),
            revenueSharingRatio: { requestingOrg: 50, lendingOrg: 50 },
            status: 'active',
            createdAt: new Date(),
          };

          expect(isSecondmentActive(agreement, now)).toBe(false);
        },
      ),
      { numRuns: 100 },
    );
  });

  /**
   * **Validates: Requirements 8.5**
   *
   * For any agreement with status 'completed' or 'cancelled',
   * shouldRevokeAccess should return true.
   */
  it('completed or cancelled agreement should revoke access', () => {
    fc.assert(
      fc.property(
        agreementArb({
          status: fc.constantFrom<CollaborationAgreement['status']>(
            'completed',
            'cancelled',
          ),
        }),
        dateArb,
        (agreement, now) => {
          expect(shouldRevokeAccess(agreement, now)).toBe(true);
        },
      ),
      { numRuns: 100 },
    );
  });

  /**
   * **Validates: Requirements 8.5**
   *
   * For any active agreement past its endDate,
   * shouldRevokeAccess should return true.
   */
  it('active agreement past endDate should revoke access', () => {
    fc.assert(
      fc.property(
        dateArb,
        fc.integer({ min: 1, max: 365 * 24 * 60 * 60 * 1000 }),
        fc.integer({ min: 1, max: 365 * 24 * 60 * 60 * 1000 }),
        uuidArb,
        (startDate, durationMs, pastMs, id) => {
          const endDate = new Date(startDate.getTime() + durationMs);
          const now = new Date(endDate.getTime() + pastMs);

          const agreement: CollaborationAgreement = {
            id,
            requestingOrgId: 'org-a',
            lendingOrgId: 'org-b',
            borrowedEmployeeId: 'emp-1',
            startDate,
            endDate,
            revenueSharingRatio: { requestingOrg: 50, lendingOrg: 50 },
            status: 'active',
            createdAt: new Date(),
          };

          expect(shouldRevokeAccess(agreement, now)).toBe(true);
        },
      ),
      { numRuns: 100 },
    );
  });

  /**
   * **Validates: Requirements 8.2, 8.5**
   *
   * isSecondmentActive and shouldRevokeAccess are mutually exclusive
   * for active agreements with an endDate: if one is true, the other is false.
   */
  it('isSecondmentActive and shouldRevokeAccess are mutually exclusive for active agreements with endDate', () => {
    fc.assert(
      fc.property(
        dateArb,
        fc.integer({ min: 1, max: 365 * 24 * 60 * 60 * 1000 }),
        dateArb,
        uuidArb,
        (startDate, durationMs, now, id) => {
          const endDate = new Date(startDate.getTime() + durationMs);
          const agreement: CollaborationAgreement = {
            id,
            requestingOrgId: 'org-a',
            lendingOrgId: 'org-b',
            borrowedEmployeeId: 'emp-1',
            startDate,
            endDate,
            revenueSharingRatio: { requestingOrg: 50, lendingOrg: 50 },
            status: 'active',
            createdAt: new Date(),
          };

          const active = isSecondmentActive(agreement, now);
          const revoke = shouldRevokeAccess(agreement, now);

          // They should never both be true
          expect(active && revoke).toBe(false);
        },
      ),
      { numRuns: 100 },
    );
  });
});

// ---- Property 17 Tests ----

describe('Feature: ai-content-studio, Property 17: 跨组织收益分配正确性', () => {
  /**
   * **Validates: Requirements 8.4**
   *
   * For any totalRevenue and valid ratio (summing to 100),
   * requestingOrgShare + lendingOrgShare ≈ totalRevenue (within rounding tolerance).
   */
  it('requestingOrgShare + lendingOrgShare ≈ totalRevenue for valid ratios', () => {
    fc.assert(
      fc.property(positiveRevenueArb, validRatioArb, (totalRevenue, ratio) => {
        const { requestingOrgShare, lendingOrgShare } = computeCollaborationShares(
          totalRevenue,
          ratio,
        );

        expect(
          Math.abs(requestingOrgShare + lendingOrgShare - totalRevenue),
        ).toBeLessThanOrEqual(0.02);
      }),
      { numRuns: 100 },
    );
  });

  /**
   * **Validates: Requirements 8.4**
   *
   * Each share matches the formula: Math.round(totalRevenue * orgPercent) / 100.
   */
  it('each share matches the expected formula', () => {
    fc.assert(
      fc.property(positiveRevenueArb, validRatioArb, (totalRevenue, ratio) => {
        const { requestingOrgShare, lendingOrgShare } = computeCollaborationShares(
          totalRevenue,
          ratio,
        );

        const expectedReq = Math.round(totalRevenue * ratio.requestingOrg) / 100;
        const expectedLend = Math.round(totalRevenue * ratio.lendingOrg) / 100;

        expect(requestingOrgShare).toBe(expectedReq);
        expect(lendingOrgShare).toBe(expectedLend);
      }),
      { numRuns: 100 },
    );
  });

  /**
   * **Validates: Requirements 8.4**
   *
   * Both shares should be non-negative for valid ratios and positive revenue.
   */
  it('shares are non-negative for valid ratios and positive revenue', () => {
    fc.assert(
      fc.property(positiveRevenueArb, validRatioArb, (totalRevenue, ratio) => {
        const { requestingOrgShare, lendingOrgShare } = computeCollaborationShares(
          totalRevenue,
          ratio,
        );

        expect(requestingOrgShare).toBeGreaterThanOrEqual(0);
        expect(lendingOrgShare).toBeGreaterThanOrEqual(0);
      }),
      { numRuns: 100 },
    );
  });

  /**
   * **Validates: Requirements 8.4**
   *
   * When ratio is 100/0, requesting org gets all revenue; lending org gets 0.
   * When ratio is 0/100, lending org gets all revenue; requesting org gets 0.
   */
  it('extreme ratios allocate all revenue to one side', () => {
    fc.assert(
      fc.property(positiveRevenueArb, (totalRevenue) => {
        const allToReq = computeCollaborationShares(totalRevenue, {
          requestingOrg: 100,
          lendingOrg: 0,
        });
        expect(allToReq.requestingOrgShare).toBeCloseTo(totalRevenue, 1);
        expect(allToReq.lendingOrgShare).toBe(0);

        const allToLend = computeCollaborationShares(totalRevenue, {
          requestingOrg: 0,
          lendingOrg: 100,
        });
        expect(allToLend.requestingOrgShare).toBe(0);
        expect(allToLend.lendingOrgShare).toBeCloseTo(totalRevenue, 1);
      }),
      { numRuns: 100 },
    );
  });
});
