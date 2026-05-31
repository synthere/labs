// ============================================================
// Property 1: 任务消息格式往返一致性 — Property-Based Tests
// Feature: ai-content-studio, Property 1: 任务消息格式往返一致性
// Validates: Requirements 2.7
// ============================================================

import { describe, it, expect, vi } from 'vitest';
import * as fc from 'fast-check';

// Mock createSupabaseServer to avoid Supabase client initialization at module load
vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServer: vi.fn().mockResolvedValue({ from: vi.fn() }),
}));

import { serializeMessage, deserializeMessage } from './communication-protocol';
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

/** Arbitrary TaskAssignmentMessage */
const arbTaskAssignment: fc.Arbitrary<TaskAssignmentMessage> = fc.record({
  taskId: nonEmptyString,
  initiatorId: nonEmptyString,
  receiverId: nonEmptyString,
  taskDescription: nonEmptyString,
  deadline: arbDate,
  acceptanceCriteria: nonEmptyString,
});

/** Arbitrary DeliveryMessage */
const arbDelivery: fc.Arbitrary<DeliveryMessage> = fc.record({
  taskId: nonEmptyString,
  deliveryContent: nonEmptyString,
  deliveryTime: arbDate,
  selfEvaluation: nonEmptyString,
  revisionRound: fc.integer({ min: 1, max: 50 }),
});

/** Arbitrary FeedbackMessage */
const arbFeedback: fc.Arbitrary<FeedbackMessage> = fc.record({
  taskId: nonEmptyString,
  feedbackContent: nonEmptyString,
  revisionSuggestions: nonEmptyString,
  acceptanceStatus: fc.constantFrom('accepted' as const, 'rejected' as const),
  peerRating: fc.option(fc.integer({ min: 1, max: 5 }), { nil: undefined }),
});

/** Arbitrary TaskMessage (union of all three types) */
const arbTaskMessage = fc.oneof(arbTaskAssignment, arbDelivery, arbFeedback);

// ---- Helpers ----

/**
 * Deep-compare two message objects, comparing Date fields by getTime()
 * and all other fields by strict equality.
 */
function messagesAreEquivalent(
  original: Record<string, unknown>,
  restored: Record<string, unknown>,
): boolean {
  /** JSON round-trip omits undefined keys; treat as equivalent to missing. */
  const keys = Object.keys(original).filter((k) => original[k] !== undefined);
  const restKeys = Object.keys(restored);
  if (keys.length !== restKeys.length) return false;

  for (const key of keys) {
    const origVal = original[key];
    const restVal = restored[key];

    if (origVal instanceof Date) {
      if (!(restVal instanceof Date)) return false;
      if (origVal.getTime() !== restVal.getTime()) return false;
    } else {
      if (origVal !== restVal) return false;
    }
  }
  return true;
}

// ---- Property Tests ----

describe('Feature: ai-content-studio, Property 1: 任务消息格式往返一致性', () => {
  /**
   * Validates: Requirements 2.7
   *
   * For any valid TaskAssignmentMessage, serializing then deserializing
   * should produce an equivalent object (Date fields compared by getTime(),
   * string fields by strict equality).
   */
  it('TaskAssignmentMessage roundtrip: deserialize(serialize(msg)) ≡ msg', () => {
    fc.assert(
      fc.property(arbTaskAssignment, (msg) => {
        const restored = deserializeMessage(serializeMessage(msg));
        expect(
          messagesAreEquivalent(
            msg as unknown as Record<string, unknown>,
            restored as unknown as Record<string, unknown>,
          ),
        ).toBe(true);
      }),
      { numRuns: 100 },
    );
  });

  /**
   * Validates: Requirements 2.7
   *
   * For any valid DeliveryMessage, serializing then deserializing
   * should produce an equivalent object.
   */
  it('DeliveryMessage roundtrip: deserialize(serialize(msg)) ≡ msg', () => {
    fc.assert(
      fc.property(arbDelivery, (msg) => {
        const restored = deserializeMessage(serializeMessage(msg));
        expect(
          messagesAreEquivalent(
            msg as unknown as Record<string, unknown>,
            restored as unknown as Record<string, unknown>,
          ),
        ).toBe(true);
      }),
      { numRuns: 100 },
    );
  });

  /**
   * Validates: Requirements 2.7
   *
   * For any valid FeedbackMessage, serializing then deserializing
   * should produce an equivalent object.
   */
  it('FeedbackMessage roundtrip: deserialize(serialize(msg)) ≡ msg', () => {
    fc.assert(
      fc.property(arbFeedback, (msg) => {
        const restored = deserializeMessage(serializeMessage(msg));
        expect(
          messagesAreEquivalent(
            msg as unknown as Record<string, unknown>,
            restored as unknown as Record<string, unknown>,
          ),
        ).toBe(true);
      }),
      { numRuns: 100 },
    );
  });

  /**
   * Validates: Requirements 2.7
   *
   * For any valid TaskMessage (any of the three types), serializing
   * then deserializing should produce an equivalent object.
   */
  it('any TaskMessage roundtrip: deserialize(serialize(msg)) ≡ msg', () => {
    fc.assert(
      fc.property(arbTaskMessage, (msg) => {
        const restored = deserializeMessage(serializeMessage(msg));
        expect(
          messagesAreEquivalent(
            msg as unknown as Record<string, unknown>,
            restored as unknown as Record<string, unknown>,
          ),
        ).toBe(true);
      }),
      { numRuns: 100 },
    );
  });
});
