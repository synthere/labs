// ============================================================
// Property 2: 消息格式验证完整性 — Property-Based Tests
// Feature: ai-content-studio, Property 2: 消息格式验证完整性
// Validates: Requirements 2.1, 2.2, 2.3, 2.4, 2.5
// ============================================================

import { describe, it, expect, vi } from 'vitest';
import * as fc from 'fast-check';

// Mock createSupabaseServer to avoid Supabase client initialization at module load
vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServer: vi.fn().mockResolvedValue({ from: vi.fn() }),
}));

import { validateMessage } from './communication-protocol';
import type {
  TaskAssignmentMessage,
  DeliveryMessage,
  FeedbackMessage,
} from '@/types/communication';

// ---- Arbitraries ----

/** Non-empty trimmed string */
const nonEmptyString = fc.string({ minLength: 1 }).filter((s) => s.trim().length > 0);

/** Arbitrary Date (valid, finite timestamps) */
const arbDate = fc
  .integer({ min: 0, max: 2_000_000_000_000 })
  .map((ms) => new Date(ms));

/** Complete valid TaskAssignmentMessage */
const arbValidTaskAssignment: fc.Arbitrary<TaskAssignmentMessage> = fc.record({
  taskId: nonEmptyString,
  initiatorId: nonEmptyString,
  receiverId: nonEmptyString,
  taskDescription: nonEmptyString,
  deadline: arbDate,
  acceptanceCriteria: nonEmptyString,
});

/** Complete valid DeliveryMessage */
const arbValidDelivery: fc.Arbitrary<DeliveryMessage> = fc.record({
  taskId: nonEmptyString,
  deliveryContent: nonEmptyString,
  deliveryTime: arbDate,
  selfEvaluation: nonEmptyString,
  revisionRound: fc.integer({ min: 1, max: 50 }),
});

/** Complete valid FeedbackMessage */
const arbValidFeedback: fc.Arbitrary<FeedbackMessage> = fc.record({
  taskId: nonEmptyString,
  feedbackContent: nonEmptyString,
  revisionSuggestions: nonEmptyString,
  acceptanceStatus: fc.constantFrom('accepted' as const, 'rejected' as const),
  peerRating: fc.option(fc.integer({ min: 1, max: 5 }), { nil: undefined }),
});

// ---- Required field definitions ----

const TASK_ASSIGNMENT_FIELDS: (keyof TaskAssignmentMessage)[] = [
  'taskId', 'initiatorId', 'receiverId', 'taskDescription', 'deadline', 'acceptanceCriteria',
];

const DELIVERY_FIELDS: (keyof DeliveryMessage)[] = [
  'taskId', 'deliveryContent', 'deliveryTime', 'selfEvaluation',
];

const FEEDBACK_FIELDS: (keyof FeedbackMessage)[] = [
  'taskId', 'feedbackContent', 'revisionSuggestions', 'acceptanceStatus',
];

// ---- Helpers ----

/**
 * Given a complete message object and a non-empty subset of its keys,
 * returns a copy with those keys deleted.
 */
function removeFields<T extends Record<string, unknown>>(
  msg: T,
  fieldsToRemove: string[],
): Partial<T> {
  const copy = { ...msg };
  for (const field of fieldsToRemove) {
    delete copy[field as keyof T];
  }
  return copy;
}

/**
 * Generates a non-empty subset of the given array.
 */
function arbNonEmptySubset<T>(items: readonly T[]): fc.Arbitrary<T[]> {
  return fc
    .subarray([...items], { minLength: 1, maxLength: items.length })
    .filter((arr) => arr.length > 0);
}

// ---- Property Tests ----

describe('Feature: ai-content-studio, Property 2: 消息格式验证完整性', () => {
  // ================================================================
  // Sub-property A: Valid messages (all required fields present) pass
  // ================================================================

  /**
   * Validates: Requirements 2.1, 2.4
   * A complete TaskAssignmentMessage with all required fields should pass validation.
   */
  it('valid TaskAssignmentMessage passes validation', () => {
    fc.assert(
      fc.property(arbValidTaskAssignment, (msg) => {
        const result = validateMessage(msg);
        expect(result.valid).toBe(true);
        expect(result.errors).toBeUndefined();
      }),
      { numRuns: 100 },
    );
  });

  /**
   * Validates: Requirements 2.2, 2.4
   * A complete DeliveryMessage with all required fields should pass validation.
   */
  it('valid DeliveryMessage passes validation', () => {
    fc.assert(
      fc.property(arbValidDelivery, (msg) => {
        const result = validateMessage(msg);
        expect(result.valid).toBe(true);
        expect(result.errors).toBeUndefined();
      }),
      { numRuns: 100 },
    );
  });

  /**
   * Validates: Requirements 2.3, 2.4
   * A complete FeedbackMessage with all required fields should pass validation.
   */
  it('valid FeedbackMessage passes validation', () => {
    fc.assert(
      fc.property(arbValidFeedback, (msg) => {
        const result = validateMessage(msg);
        expect(result.valid).toBe(true);
        expect(result.errors).toBeUndefined();
      }),
      { numRuns: 100 },
    );
  });

  // ================================================================
  // Sub-property B: Messages with removed required fields fail
  // ================================================================

  /**
   * Validates: Requirements 2.1, 2.5
   * A TaskAssignmentMessage with any required field(s) removed should fail validation
   * and return descriptive errors.
   */
  it('TaskAssignmentMessage with missing required fields fails validation', () => {
    fc.assert(
      fc.property(
        arbValidTaskAssignment,
        arbNonEmptySubset(TASK_ASSIGNMENT_FIELDS),
        (msg, fieldsToRemove) => {
          const incomplete = removeFields(
            msg as unknown as Record<string, unknown>,
            fieldsToRemove as string[],
          );
          const result = validateMessage(incomplete as unknown as TaskAssignmentMessage);
          expect(result.valid).toBe(false);
          expect(result.errors).toBeDefined();
          expect(result.errors!.length).toBeGreaterThan(0);
          // Each error should be a descriptive string
          for (const err of result.errors!) {
            expect(typeof err).toBe('string');
            expect(err.length).toBeGreaterThan(0);
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  /**
   * Validates: Requirements 2.2, 2.5
   * A DeliveryMessage with any required field(s) removed should fail validation
   * and return descriptive errors.
   */
  it('DeliveryMessage with missing required fields fails validation', () => {
    fc.assert(
      fc.property(
        arbValidDelivery,
        arbNonEmptySubset(DELIVERY_FIELDS),
        (msg, fieldsToRemove) => {
          const incomplete = removeFields(
            msg as unknown as Record<string, unknown>,
            fieldsToRemove as string[],
          );
          const result = validateMessage(incomplete as unknown as DeliveryMessage);
          expect(result.valid).toBe(false);
          expect(result.errors).toBeDefined();
          expect(result.errors!.length).toBeGreaterThan(0);
          for (const err of result.errors!) {
            expect(typeof err).toBe('string');
            expect(err.length).toBeGreaterThan(0);
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  /**
   * Validates: Requirements 2.3, 2.5
   * A FeedbackMessage with any required field(s) removed should fail validation
   * and return descriptive errors.
   */
  it('FeedbackMessage with missing required fields fails validation', () => {
    fc.assert(
      fc.property(
        arbValidFeedback,
        arbNonEmptySubset(FEEDBACK_FIELDS),
        (msg, fieldsToRemove) => {
          const incomplete = removeFields(
            msg as unknown as Record<string, unknown>,
            fieldsToRemove as string[],
          );
          const result = validateMessage(incomplete as unknown as FeedbackMessage);
          expect(result.valid).toBe(false);
          expect(result.errors).toBeDefined();
          expect(result.errors!.length).toBeGreaterThan(0);
          for (const err of result.errors!) {
            expect(typeof err).toBe('string');
            expect(err.length).toBeGreaterThan(0);
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  // ================================================================
  // Sub-property C: FeedbackMessage with invalid acceptanceStatus fails
  // ================================================================

  /**
   * Validates: Requirements 2.3, 2.5
   * A FeedbackMessage with an acceptanceStatus that is neither 'accepted' nor 'rejected'
   * should fail validation with a descriptive error.
   */
  it('FeedbackMessage with invalid acceptanceStatus fails validation', () => {
    const invalidStatus = fc
      .string({ minLength: 1 })
      .filter((s) => s !== 'accepted' && s !== 'rejected' && s.trim().length > 0);

    fc.assert(
      fc.property(arbValidFeedback, invalidStatus, (msg, badStatus) => {
        const tampered = { ...msg, acceptanceStatus: badStatus as 'accepted' | 'rejected' };
        const result = validateMessage(tampered);
        expect(result.valid).toBe(false);
        expect(result.errors).toBeDefined();
        expect(result.errors!.length).toBeGreaterThan(0);
        // At least one error should mention acceptanceStatus
        const hasStatusError = result.errors!.some((e) =>
          e.toLowerCase().includes('acceptancestatus'),
        );
        expect(hasStatusError).toBe(true);
      }),
      { numRuns: 100 },
    );
  });
});
