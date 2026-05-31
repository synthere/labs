// ============================================================
// Property 19 — Property-Based Tests
// Feature: ai-content-studio
// Validates: Requirements 11.3, 11.4, 11.5, 11.6
// ============================================================

import { describe, it, expect, vi } from 'vitest';
import * as fc from 'fast-check';

// ---- Mock createSupabaseServer to prevent Supabase client initialization ----

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServer: vi.fn().mockResolvedValue({ from: vi.fn() }),
}));

import { computeBalance, canCharge } from './employee-credit-ledger';
import type { LedgerEntry } from './employee-credit-ledger';

// ---- Arbitraries ----

const uuidArb = fc.string({ minLength: 4, maxLength: 12 }).map((s) => `id-${s}`);

const dateArb = fc
  .integer({ min: 1_600_000_000_000, max: 1_900_000_000_000 })
  .map((ms) => new Date(ms));

const positiveAmountArb = fc.double({ min: 0.01, max: 10_000, noNaN: true });

/** Generate a single issue LedgerEntry */
function issueEntryArb(employeeId?: string): fc.Arbitrary<LedgerEntry> {
  return fc
    .tuple(uuidArb, employeeId ? fc.constant(employeeId) : uuidArb, positiveAmountArb, uuidArb, dateArb)
    .map(([id, empId, amount, reason, timestamp]) => ({
      id,
      employeeId: empId,
      type: 'issue' as const,
      amount,
      reason: `issue-${reason}`,
      timestamp,
      balanceAfter: 0, // placeholder, not used by computeBalance
    }));
}

/**
 * Generate a valid sequence of entries where charges never exceed the running balance.
 * This ensures the balance is always non-negative throughout the sequence.
 */
function validEntrySequenceArb(): fc.Arbitrary<LedgerEntry[]> {
  return fc
    .array(
      fc.tuple(
        fc.constantFrom('issue', 'charge') as fc.Arbitrary<'issue' | 'charge'>,
        positiveAmountArb,
        uuidArb,
        uuidArb,
        dateArb,
      ),
      { minLength: 1, maxLength: 30 },
    )
    .map((tuples) => {
      const entries: LedgerEntry[] = [];
      let runningBalance = 0;

      for (const [type, rawAmount, id, reason, timestamp] of tuples) {
        if (type === 'issue') {
          runningBalance += rawAmount;
          entries.push({
            id,
            employeeId: 'emp-1',
            type: 'issue',
            amount: rawAmount,
            reason: `issue-${reason}`,
            timestamp,
            balanceAfter: runningBalance,
          });
        } else {
          // Clamp charge amount to not exceed running balance
          if (runningBalance <= 0) continue;
          const chargeAmount = Math.min(rawAmount, runningBalance);
          runningBalance -= chargeAmount;
          entries.push({
            id,
            employeeId: 'emp-1',
            type: 'charge',
            amount: chargeAmount,
            reason: `charge-${reason}`,
            timestamp,
            balanceAfter: runningBalance,
          });
        }
      }

      return entries;
    })
    .filter((entries) => entries.length > 0);
}

// ---- Property 19 Tests ----

describe('Feature: ai-content-studio, Property 19: Credit balance consistency', () => {
  /**
   * **Validates: Requirements 11.3, 11.4**
   *
   * For any sequence of issue-only entries, computeBalance equals the sum of all amounts.
   */
  it('computeBalance for issue-only entries equals sum of all amounts', () => {
    fc.assert(
      fc.property(
        fc.array(issueEntryArb('emp-1'), { minLength: 1, maxLength: 30 }),
        (entries) => {
          const balance = computeBalance(entries);
          const expectedSum = entries.reduce((sum, e) => sum + e.amount, 0);
          expect(balance).toBeCloseTo(expectedSum, 8);
        },
      ),
      { numRuns: 100 },
    );
  });

  /**
   * **Validates: Requirements 11.3, 11.4**
   *
   * For any valid sequence (issues and charges where charges never exceed running balance),
   * computeBalance = sum(issue amounts) - sum(charge amounts).
   */
  it('computeBalance equals sum(issues) - sum(charges) for valid sequences', () => {
    fc.assert(
      fc.property(validEntrySequenceArb(), (entries) => {
        const balance = computeBalance(entries);
        const totalIssued = entries
          .filter((e) => e.type === 'issue')
          .reduce((sum, e) => sum + e.amount, 0);
        const totalCharged = entries
          .filter((e) => e.type === 'charge')
          .reduce((sum, e) => sum + e.amount, 0);
        expect(balance).toBeCloseTo(totalIssued - totalCharged, 8);
      }),
      { numRuns: 100 },
    );
  });

  /**
   * **Validates: Requirements 11.5**
   *
   * For any valid sequence where charges never exceed the running balance,
   * computeBalance is always non-negative.
   */
  it('computeBalance is non-negative when charges never exceed running balance', () => {
    fc.assert(
      fc.property(validEntrySequenceArb(), (entries) => {
        const balance = computeBalance(entries);
        expect(balance).toBeGreaterThanOrEqual(-1e-9); // tolerance for floating point
      }),
      { numRuns: 100 },
    );
  });

  /**
   * **Validates: Requirements 11.5, 11.6**
   *
   * canCharge returns true if and only if currentBalance >= amount.
   */
  it('canCharge returns true iff currentBalance >= amount', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 100_000, noNaN: true }),
        fc.double({ min: 0, max: 100_000, noNaN: true }),
        (balance, amount) => {
          const result = canCharge(balance, amount);
          expect(result).toBe(balance >= amount);
        },
      ),
      { numRuns: 100 },
    );
  });

  /**
   * **Validates: Requirements 11.6**
   *
   * For any positive charge amount and zero balance, canCharge returns false.
   */
  it('canCharge returns false when balance is 0 and amount > 0', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0.01, max: 100_000, noNaN: true }),
        (amount) => {
          expect(canCharge(0, amount)).toBe(false);
        },
      ),
      { numRuns: 100 },
    );
  });

  /**
   * **Validates: Requirements 11.3, 11.4**
   *
   * For any valid entry sequence, the final balanceAfter should match computeBalance.
   */
  it('final balanceAfter matches computeBalance for valid sequences', () => {
    fc.assert(
      fc.property(validEntrySequenceArb(), (entries) => {
        const computed = computeBalance(entries);
        const lastEntry = entries[entries.length - 1];
        expect(lastEntry.balanceAfter).toBeCloseTo(computed, 8);
      }),
      { numRuns: 100 },
    );
  });
});
