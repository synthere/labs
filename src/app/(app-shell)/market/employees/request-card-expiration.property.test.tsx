// ============================================================
// Property 4 — Property-Based Test
// Feature: recruitment-requests-display
// Validates: Requirements 3.5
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

import { RequestCard } from './market-employees-page-client';

const ALL_STATUSES: RecruitmentRequestStatus[] = ['open', 'paused', 'filled', 'expired', 'cancelled'];

const safeDateIso = fc.integer({ min: 946684800000, max: 1924905600000 }).map((ms) => new Date(ms).toISOString());

const baseRequestArb = fc.record({
  id: fc.uuid(),
  organizationId: fc.uuid(),
  roleId: fc.uuid(),
  initiatedByEmployeeId: fc.option(fc.uuid(), { nil: undefined }),
  initiatedByTaskId: fc.option(fc.uuid(), { nil: undefined }),
  staffingReason: fc.string({ minLength: 0, maxLength: 100 }),
  capabilityRequirements: fc.array(fc.string({ minLength: 1, maxLength: 30 }), { minLength: 0, maxLength: 5 }),
  requestStatus: fc.constantFrom(...ALL_STATUSES),
  payloadJson: fc.constant({} as Record<string, unknown>),
  createdAt: safeDateIso,
  updatedAt: safeDateIso,
});

const mockT = (key: string) => `[${key}]`;

describe('Feature: recruitment-requests-display, Property 4: 过期时间条件展示', () => {
  /**
   * **Validates: Requirements 3.5**
   *
   * For any RecruitmentRequest, when expiresAt is present the card shows
   * the expiration section; when absent, it does not.
   */
  it('shows expiration time only when expiresAt is present', () => {
    fc.assert(
      fc.property(
        baseRequestArb,
        fc.boolean(),
        (base, hasExpiry) => {
          const request: RecruitmentRequest = hasExpiry
            ? { ...base, expiresAt: new Date().toISOString() }
            : { ...base, expiresAt: undefined };

          const html = renderToStaticMarkup(
            React.createElement(RequestCard, {
              request,
              roleNameMap: new Map(),
              t: mockT,
            }),
          );

          if (hasExpiry) {
            expect(html).toContain('data-testid="request-expires"');
            expect(html).toContain('[market.employees.requestFieldExpires]');
          } else {
            expect(html).not.toContain('data-testid="request-expires"');
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});
