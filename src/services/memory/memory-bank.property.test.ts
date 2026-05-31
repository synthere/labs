// ============================================================
// Property 18 — Property-Based Tests
// Feature: ai-content-studio
// Validates: Requirements 11.8
// ============================================================

import { describe, it, expect, vi } from 'vitest';
import * as fc from 'fast-check';

// ---- Mock createSupabaseServer to prevent Supabase client initialization ----

vi.mock('@/lib/supabase/workflow-db-context', () => ({
  getWorkflowDbClientOrServer: vi.fn().mockResolvedValue({ from: vi.fn(), storage: { from: vi.fn() } }),
}));

import {
  computeChecksum,
  verifyChecksum,
  buildStoragePath,
} from './memory-bank';
import type { MemoryContents, CollaborationRecord } from './memory-bank';

// ---- Arbitraries ----

const nonEmptyStringArb = fc.string({ minLength: 1, maxLength: 100 });

const collaborationRecordArb: fc.Arbitrary<CollaborationRecord> = fc.record({
  partnerId: nonEmptyStringArb,
  taskId: nonEmptyStringArb,
  outcome: nonEmptyStringArb,
});

const memoryContentsArb: fc.Arbitrary<MemoryContents> = fc.record({
  pastWorks: fc.array(fc.string({ maxLength: 200 }), { minLength: 0, maxLength: 10 }),
  collaborationRecords: fc.array(collaborationRecordArb, { minLength: 0, maxLength: 10 }),
  capabilityStatements: fc.array(fc.string({ maxLength: 200 }), { minLength: 0, maxLength: 10 }),
});

// ---- Property 18 Tests ----

describe('Feature: ai-content-studio, Property 18: 记忆银行存储恢复往返一致性', () => {
  /**
   * **Validates: Requirements 11.8**
   *
   * For any MemoryContents, computeChecksum is deterministic:
   * calling it twice on the same input produces the same result.
   */
  it('computeChecksum is deterministic (same input → same output)', () => {
    fc.assert(
      fc.property(memoryContentsArb, (contents) => {
        const checksum1 = computeChecksum(contents);
        const checksum2 = computeChecksum(contents);
        expect(checksum1).toBe(checksum2);
      }),
      { numRuns: 100 },
    );
  });

  /**
   * **Validates: Requirements 11.8**
   *
   * For any MemoryContents, verifyChecksum(contents, computeChecksum(contents))
   * is always true (round-trip verification).
   */
  it('verifyChecksum returns true for checksum produced by computeChecksum (round-trip)', () => {
    fc.assert(
      fc.property(memoryContentsArb, (contents) => {
        const checksum = computeChecksum(contents);
        expect(verifyChecksum(contents, checksum)).toBe(true);
      }),
      { numRuns: 100 },
    );
  });

  /**
   * **Validates: Requirements 11.8**
   *
   * For any MemoryContents and a wrong checksum (different from the computed one),
   * verifyChecksum returns false.
   */
  it('verifyChecksum returns false for an incorrect checksum', () => {
    fc.assert(
      fc.property(
        memoryContentsArb,
        fc.string({ minLength: 8, maxLength: 8 }),
        (contents, randomChecksum) => {
          const correctChecksum = computeChecksum(contents);
          // Only test when the random checksum differs from the correct one
          fc.pre(randomChecksum !== correctChecksum);
          expect(verifyChecksum(contents, randomChecksum)).toBe(false);
        },
      ),
      { numRuns: 100 },
    );
  });

  /**
   * **Validates: Requirements 11.8**
   *
   * computeChecksum always returns an 8-character hex string.
   */
  it('computeChecksum produces an 8-character hex string', () => {
    fc.assert(
      fc.property(memoryContentsArb, (contents) => {
        const checksum = computeChecksum(contents);
        expect(checksum).toMatch(/^[0-9a-f]{8}$/);
      }),
      { numRuns: 100 },
    );
  });

  /**
   * **Validates: Requirements 11.8**
   *
   * JSON serialization round-trip: JSON.parse(JSON.stringify(contents))
   * produces equivalent MemoryContents that yields the same checksum.
   */
  it('JSON serialization round-trip preserves checksum equivalence', () => {
    fc.assert(
      fc.property(memoryContentsArb, (contents) => {
        const serialized = JSON.stringify(contents);
        const deserialized: MemoryContents = JSON.parse(serialized);

        const originalChecksum = computeChecksum(contents);
        const roundTripChecksum = computeChecksum(deserialized);

        expect(roundTripChecksum).toBe(originalChecksum);
        expect(verifyChecksum(deserialized, originalChecksum)).toBe(true);
      }),
      { numRuns: 100 },
    );
  });

  /**
   * **Validates: Requirements 11.8**
   *
   * buildStoragePath always produces the expected format:
   * memory-packages/{employeeId}/{packageId}.json
   */
  it('buildStoragePath produces the correct format', () => {
    fc.assert(
      fc.property(
        nonEmptyStringArb,
        nonEmptyStringArb,
        (employeeId, packageId) => {
          const path = buildStoragePath(employeeId, packageId);
          expect(path).toBe(`memory-packages/${employeeId}/${packageId}.json`);
        },
      ),
      { numRuns: 100 },
    );
  });
});
