// ============================================================
// Property 6 — Property-Based Tests
// Feature: ai-content-studio
// Validates: Requirements 9.1, 9.2, 9.5
// ============================================================

import { describe, it, expect, vi } from 'vitest';
import * as fc from 'fast-check';

// ---- Mock createSupabaseServer to prevent Supabase client initialization ----

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServer: vi.fn().mockResolvedValue({ from: vi.fn() }),
}));

import { computeEmployeeTotals } from './contribution';
import type { ParticipationRecord } from './contribution';

// ---- Arbitraries ----

const uuidArb = fc.string({ minLength: 4, maxLength: 12 }).map((s) => `id-${s}`);

const dateArb = fc
  .integer({ min: 1_600_000_000_000, max: 1_900_000_000_000 })
  .map((ms) => new Date(ms));

/** Default participation types with their expected coefficients */
const DEFAULT_COEFFICIENTS: Record<string, number> = {
  executor: 1.0,
  reviewer: 0.3,
  visual_contributor: 0.5,
};

const defaultParticipationTypeArb = fc.constantFrom('executor', 'reviewer', 'visual_contributor');

/** Generate a ParticipationRecord with a known coefficient matching its type */
function participationRecordArb(opts?: {
  employeeId?: fc.Arbitrary<string>;
  participationType?: fc.Arbitrary<string>;
  coefficient?: (type: string) => number;
}): fc.Arbitrary<ParticipationRecord> {
  const empArb = opts?.employeeId ?? uuidArb;
  const typeArb = opts?.participationType ?? defaultParticipationTypeArb;
  const coeffFn = opts?.coefficient ?? ((t: string) => DEFAULT_COEFFICIENTS[t] ?? 0);

  return fc
    .tuple(uuidArb, uuidArb, empArb, uuidArb, typeArb, dateArb)
    .map(([id, taskId, employeeId, organizationId, participationType, recordedAt]) => ({
      id,
      taskId,
      employeeId,
      organizationId,
      participationType,
      coefficient: coeffFn(participationType),
      recordedAt,
    }));
}

// ---- Property 6 Tests ----

describe('Feature: ai-content-studio, Property 6: 贡献系数赋值正确性', () => {
  /**
   * **Validates: Requirements 9.1, 9.2**
   *
   * For any set of participation records with default coefficients,
   * the total coefficient per employee should equal the sum of individual coefficients.
   */
  it('total coefficient per employee equals sum of individual record coefficients', () => {
    fc.assert(
      fc.property(
        fc.array(participationRecordArb(), { minLength: 1, maxLength: 30 }),
        (records) => {
          const results = computeEmployeeTotals(records);

          // Build expected totals per employee
          const expected = new Map<string, number>();
          for (const rec of records) {
            expected.set(
              rec.employeeId,
              (expected.get(rec.employeeId) ?? 0) + rec.coefficient,
            );
          }

          for (const emp of results) {
            const expectedTotal = expected.get(emp.employeeId) ?? 0;
            expect(emp.totalCoefficient).toBeCloseTo(expectedTotal, 10);
          }

          // Every employee in records should appear in results
          expect(results.length).toBe(expected.size);
        },
      ),
      { numRuns: 100 },
    );
  });

  /**
   * **Validates: Requirements 9.2**
   *
   * Records with the same participation type should use the same coefficient value
   * (matching the configured default: executor=1.0, reviewer=0.3, visual_contributor=0.5).
   */
  it('records of the same participation type carry the configured coefficient', () => {
    fc.assert(
      fc.property(
        fc.array(participationRecordArb(), { minLength: 1, maxLength: 30 }),
        (records) => {
          for (const rec of records) {
            const expectedCoeff = DEFAULT_COEFFICIENTS[rec.participationType];
            expect(rec.coefficient).toBe(expectedCoeff);
          }

          // Also verify computeEmployeeTotals breakdown reflects correct coefficients
          const results = computeEmployeeTotals(records);
          for (const emp of results) {
            for (const breakdown of emp.participationBreakdown) {
              const expectedPerRecord = DEFAULT_COEFFICIENTS[breakdown.participationType];
              expect(breakdown.totalCoefficient).toBeCloseTo(
                expectedPerRecord * breakdown.count,
                10,
              );
            }
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  /**
   * **Validates: Requirements 9.5**
   *
   * When a new participation type is introduced with a custom coefficient,
   * computeEmployeeTotals should correctly aggregate it alongside default types.
   */
  it('custom participation type with custom coefficient is aggregated correctly', () => {
    const customTypeArb = fc.constantFrom('qa_tester', 'editor', 'translator', 'narrator');
    const customCoeffArb = fc.double({ min: 0.1, max: 5.0, noNaN: true });

    fc.assert(
      fc.property(
        customTypeArb,
        customCoeffArb,
        fc.array(participationRecordArb(), { minLength: 0, maxLength: 10 }),
        fc.integer({ min: 1, max: 5 }),
        uuidArb,
        (customType, customCoeff, defaultRecords, customCount, customEmpId) => {
          // Create records for the custom participation type
          const customRecords: ParticipationRecord[] = Array.from(
            { length: customCount },
            (_, i) => ({
              id: `custom-${i}`,
              taskId: `task-custom-${i}`,
              employeeId: customEmpId,
              organizationId: 'org-1',
              participationType: customType,
              coefficient: customCoeff,
              recordedAt: new Date(),
            }),
          );

          const allRecords = [...defaultRecords, ...customRecords];
          const results = computeEmployeeTotals(allRecords);

          // Find the custom employee's contribution
          const customEmp = results.find((r) => r.employeeId === customEmpId);
          expect(customEmp).toBeDefined();

          // The custom type breakdown should exist with correct count and total
          const customBreakdown = customEmp!.participationBreakdown.find(
            (b) => b.participationType === customType,
          );
          expect(customBreakdown).toBeDefined();
          expect(customBreakdown!.count).toBe(customCount);
          expect(customBreakdown!.totalCoefficient).toBeCloseTo(
            customCoeff * customCount,
            10,
          );
        },
      ),
      { numRuns: 100 },
    );
  });

  /**
   * **Validates: Requirements 9.1, 9.2**
   *
   * The breakdown per participation type should have correct count and totalCoefficient,
   * and the sum of all breakdown totalCoefficients should equal the employee's totalCoefficient.
   */
  it('participation breakdown sums match employee total coefficient', () => {
    fc.assert(
      fc.property(
        fc.array(participationRecordArb(), { minLength: 1, maxLength: 30 }),
        (records) => {
          const results = computeEmployeeTotals(records);

          for (const emp of results) {
            const breakdownSum = emp.participationBreakdown.reduce(
              (sum, b) => sum + b.totalCoefficient,
              0,
            );
            expect(breakdownSum).toBeCloseTo(emp.totalCoefficient, 10);

            // Verify count per type matches actual record count
            const empRecords = records.filter((r) => r.employeeId === emp.employeeId);
            for (const breakdown of emp.participationBreakdown) {
              const typeRecords = empRecords.filter(
                (r) => r.participationType === breakdown.participationType,
              );
              expect(breakdown.count).toBe(typeRecords.length);
            }
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});
