// ============================================================
// Property 5 — Property-Based Test
// Feature: recruitment-requests-display
// Validates: Requirements 3.7
// ============================================================

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { vi } from 'vitest';

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    from: vi.fn(() => ({ select: vi.fn(() => ({ in: vi.fn() })) })),
    auth: { getUser: vi.fn() },
  },
  getBrowserSupabase: vi.fn(),
}));

import { getRequestStatusBadgeVariant } from './recruitment-request-utils';
import type { RecruitmentRequestStatus } from '@/types/market';

const ALL_STATUSES: RecruitmentRequestStatus[] = ['open', 'paused', 'filled', 'expired', 'cancelled'];

const EXPECTED_MAPPING: Record<RecruitmentRequestStatus, string> = {
  open: 'warning',
  filled: 'success',
  expired: 'error',
  cancelled: 'error',
  paused: 'muted',
};

describe('Feature: recruitment-requests-display, Property 5: 状态 Badge 变体映射', () => {
  /**
   * **Validates: Requirements 3.7**
   *
   * For any valid RecruitmentRequestStatus value, getRequestStatusBadgeVariant
   * returns the correct Badge variant:
   * open → warning, filled → success, expired/cancelled → error, paused → muted.
   */
  it('maps every RecruitmentRequestStatus to the correct Badge variant', () => {
    const statusArb = fc.constantFrom(...ALL_STATUSES);

    fc.assert(
      fc.property(statusArb, (status) => {
        const result = getRequestStatusBadgeVariant(status);
        expect(result).toBe(EXPECTED_MAPPING[status]);
      }),
      { numRuns: 100 },
    );
  });
});
