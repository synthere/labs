// ============================================================
// Property 3 — Property-Based Test
// Feature: recruitment-requests-display
// Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.6, 4.2, 4.3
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

const safeCharArb = fc.mapToConstant(
  { num: 26, build: (v: number) => String.fromCharCode(97 + v) },  // a-z
  { num: 26, build: (v: number) => String.fromCharCode(65 + v) },  // A-Z
  { num: 10, build: (v: number) => String.fromCharCode(48 + v) },  // 0-9
  { num: 1, build: () => ' ' },
  { num: 1, build: () => '-' },
);

const safeDateIso = fc.integer({ min: 946684800000, max: 1924905600000 }).map((ms) => new Date(ms).toISOString());

const recruitmentRequestArb: fc.Arbitrary<RecruitmentRequest> = fc.record({
  id: fc.uuid(),
  organizationId: fc.uuid(),
  roleId: fc.uuid(),
  initiatedByEmployeeId: fc.option(fc.uuid(), { nil: undefined }),
  initiatedByTaskId: fc.option(fc.uuid(), { nil: undefined }),
  staffingReason: fc.string({ unit: safeCharArb, minLength: 0, maxLength: 80 }),
  capabilityRequirements: fc.array(
    fc.string({ unit: safeCharArb, minLength: 1, maxLength: 20 }),
    { minLength: 0, maxLength: 5 },
  ),
  requestStatus: fc.constantFrom(...ALL_STATUSES),
  expiresAt: fc.option(safeDateIso, { nil: undefined }),
  payloadJson: fc.constant({} as Record<string, unknown>),
  createdAt: safeDateIso,
  updatedAt: safeDateIso,
});

const STATUS_TEXT_KEYS: Record<RecruitmentRequestStatus, string> = {
  open: 'market.employees.requestStatusOpen',
  paused: 'market.employees.requestStatusPaused',
  filled: 'market.employees.requestStatusFilled',
  expired: 'market.employees.requestStatusExpired',
  cancelled: 'market.employees.requestStatusCancelled',
};

const mockT = (key: string) => `[${key}]`;

describe('Feature: recruitment-requests-display, Property 3: 请求卡片包含所有必需字段', () => {
  /**
   * **Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.6, 4.2, 4.3**
   *
   * For any RecruitmentRequest and roleNameMap, the rendered RequestCard contains:
   * role name (or roleId fallback), staffing reason (or default), capability tags,
   * creation time, and status Badge.
   */
  it('card contains role name, reason, capabilities, creation time, and status badge', () => {
    fc.assert(
      fc.property(
        recruitmentRequestArb,
        fc.boolean(),
        (request, hasRoleName) => {
          const roleNameMap = new Map<string, string>();
          const roleName = `TestRole-${request.roleId.slice(0, 6)}`;
          if (hasRoleName) {
            roleNameMap.set(request.roleId, roleName);
          }

          const html = renderToStaticMarkup(
            React.createElement(RequestCard, {
              request,
              roleNameMap,
              t: mockT,
            }),
          );

          // Role name or roleId fallback (these are UUIDs or simple strings, no escaping needed for roleName)
          if (hasRoleName) {
            expect(html).toContain(roleName);
          } else {
            expect(html).toContain(request.roleId);
          }

          // Staffing reason or default
          if (request.staffingReason) {
            const escapedReason = request.staffingReason
              .replace(/&/g, '&amp;')
              .replace(/</g, '&lt;')
              .replace(/>/g, '&gt;')
              .replace(/"/g, '&quot;');
            expect(html).toContain(escapedReason);
          } else {
            expect(html).toContain('[market.employees.requestNoReason]');
          }

          // Capability tags - check in HTML (special chars are escaped)
          for (const cap of request.capabilityRequirements) {
            // HTML escapes < > & " so we need to check the escaped version
            const escaped = cap
              .replace(/&/g, '&amp;')
              .replace(/</g, '&lt;')
              .replace(/>/g, '&gt;')
              .replace(/"/g, '&quot;');
            expect(html).toContain(escaped);
          }
          if (request.capabilityRequirements.length === 0) {
            expect(html).toContain('[market.employees.requestNoCapabilities]');
          }

          // Creation time label
          expect(html).toContain('[market.employees.requestFieldCreated]');

          // Status badge present with correct text
          expect(html).toContain('data-testid="request-status-badge"');
          expect(html).toContain(STATUS_TEXT_KEYS[request.requestStatus]);
        },
      ),
      { numRuns: 100 },
    );
  });
});
