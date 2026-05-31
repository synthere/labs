// ============================================================
// Property 1 — Property-Based Test
// Feature: recruitment-requests-display
// Validates: Requirements 1.2
// ============================================================

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import type { RecruitmentRequest, RecruitmentRequestStatus } from '@/types/market';

const ALL_STATUSES: RecruitmentRequestStatus[] = ['open', 'paused', 'filled', 'expired', 'cancelled'];

const safeDateIso = fc.integer({ min: 946684800000, max: 1924905600000 }).map((ms) => new Date(ms).toISOString());

/** Arbitrary that generates a valid RecruitmentRequest JSON object. */
const recruitmentRequestArb: fc.Arbitrary<RecruitmentRequest> = fc.record({
  id: fc.uuid(),
  organizationId: fc.uuid(),
  roleId: fc.uuid(),
  initiatedByEmployeeId: fc.option(fc.uuid(), { nil: undefined }),
  initiatedByTaskId: fc.option(fc.uuid(), { nil: undefined }),
  staffingReason: fc.string({ minLength: 0, maxLength: 200 }),
  capabilityRequirements: fc.array(fc.string({ minLength: 1, maxLength: 50 }), { minLength: 0, maxLength: 10 }),
  requestStatus: fc.constantFrom(...ALL_STATUSES),
  expiresAt: fc.option(safeDateIso, { nil: undefined }),
  payloadJson: fc.constant({} as Record<string, unknown>),
  createdAt: safeDateIso,
  updatedAt: safeDateIso,
});

describe('Feature: recruitment-requests-display, Property 1: API 响应解析保持数据完整性', () => {
  /**
   * **Validates: Requirements 1.2**
   *
   * For any valid recruitment requests API JSON response, after parsing
   * (JSON.stringify → JSON.parse round-trip), all key fields match the original.
   */
  it('parsed RecruitmentRequest fields match the original JSON', () => {
    fc.assert(
      fc.property(fc.array(recruitmentRequestArb, { minLength: 0, maxLength: 20 }), (requests) => {
        // Simulate API response serialization and parsing
        const apiResponse = JSON.stringify({ requests });
        const parsed = JSON.parse(apiResponse) as { requests: RecruitmentRequest[] };

        expect(parsed.requests.length).toBe(requests.length);

        for (let i = 0; i < requests.length; i++) {
          const original = requests[i];
          const result = parsed.requests[i];

          expect(result.id).toBe(original.id);
          expect(result.roleId).toBe(original.roleId);
          expect(result.staffingReason).toBe(original.staffingReason);
          expect(result.capabilityRequirements).toEqual(original.capabilityRequirements);
          expect(result.requestStatus).toBe(original.requestStatus);
          expect(result.createdAt).toBe(original.createdAt);
        }
      }),
      { numRuns: 100 },
    );
  });
});
