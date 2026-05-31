// ============================================================
// Property 2 — Property-Based Test
// Feature: recruitment-requests-display
// Validates: Requirements 2.4
// ============================================================

import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import * as fc from 'fast-check';
import { renderToStaticMarkup } from 'react-dom/server';
import type { RecruitmentRequest, RecruitmentRequestStatus } from '@/types/market';

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    from: vi.fn(() => ({ select: vi.fn(() => ({ in: vi.fn() })) })),
    auth: { getUser: vi.fn() },
  },
  getBrowserSupabase: vi.fn(),
}));

vi.mock('@/lib/i18n/language-context', () => ({
  useLanguage: () => ({ t: (k: string) => k, language: 'en', setLanguage: vi.fn(), tArray: vi.fn(), msg: {} }),
}));

vi.mock('next/link', () => ({
  default: ({ children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement>) =>
    React.createElement('a', props, children),
}));

import { RecruitmentRequestPanel } from './market-employees-page-client';

const ALL_STATUSES: RecruitmentRequestStatus[] = ['open', 'paused', 'filled', 'expired', 'cancelled'];

const safeDateIso = fc.integer({ min: 946684800000, max: 1924905600000 }).map((ms) => new Date(ms).toISOString());

const recruitmentRequestArb: fc.Arbitrary<RecruitmentRequest> = fc.record({
  id: fc.uuid(),
  organizationId: fc.uuid(),
  roleId: fc.uuid(),
  initiatedByEmployeeId: fc.option(fc.uuid(), { nil: undefined }),
  initiatedByTaskId: fc.option(fc.uuid(), { nil: undefined }),
  staffingReason: fc.string({ minLength: 0, maxLength: 100 }),
  capabilityRequirements: fc.array(fc.string({ minLength: 1, maxLength: 30 }), { minLength: 0, maxLength: 5 }),
  requestStatus: fc.constantFrom(...ALL_STATUSES),
  expiresAt: fc.option(safeDateIso, { nil: undefined }),
  payloadJson: fc.constant({} as Record<string, unknown>),
  createdAt: safeDateIso,
  updatedAt: safeDateIso,
});

const mockT = (key: string) => key;

describe('Feature: recruitment-requests-display, Property 2: 卡片数量等于请求数量', () => {
  /**
   * **Validates: Requirements 2.4**
   *
   * For any non-empty RecruitmentRequest[] list, the rendered RequestCard count
   * equals the list length.
   */
  it('renders exactly as many RequestCards as there are requests', () => {
    fc.assert(
      fc.property(
        fc.array(recruitmentRequestArb, { minLength: 1, maxLength: 15 }),
        (requests) => {
          const html = renderToStaticMarkup(
            React.createElement(RecruitmentRequestPanel, {
              requests,
              roleNameMap: new Map(),
              loading: false,
              t: mockT,
            }),
          );

          const cardCount = (html.match(/data-testid="request-card"/g) || []).length;
          expect(cardCount).toBe(requests.length);
        },
      ),
      { numRuns: 100 },
    );
  });
});
