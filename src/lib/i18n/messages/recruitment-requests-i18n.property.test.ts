// ============================================================
// Property 7, 8 — Property-Based Tests
// Feature: recruitment-requests-display
// Validates: Requirements 6.2, 6.3
// ============================================================

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { enMessages } from './en';
import { TString } from '../utils';
import type { RecruitmentRequestStatus } from '@/types/market';

// ---- Required i18n keys under market.employees ----

const REQUIRED_RECRUITMENT_KEYS = [
  'recruitmentRequestsTitle',
  'recruitmentRequestsBody',
  'noRecruitmentRequestsYet',
  'requestFieldRole',
  'requestFieldReason',
  'requestFieldCapabilities',
  'requestFieldCreated',
  'requestFieldExpires',
  'requestFieldStatus',
  'requestStatusOpen',
  'requestStatusPaused',
  'requestStatusFilled',
  'requestStatusExpired',
  'requestStatusCancelled',
] as const;

function getMarketEmployees(messages: Record<string, unknown>): Record<string, unknown> | undefined {
  const market = messages['market'] as Record<string, unknown> | undefined;
  if (!market) return undefined;
  return market['employees'] as Record<string, unknown> | undefined;
}

describe('Feature: recruitment-requests-display, Property 7: English i18n key completeness', () => {
  it('english messages contain all required recruitment request i18n keys', () => {
    const keyArb = fc.constantFrom(...REQUIRED_RECRUITMENT_KEYS);

    fc.assert(
      fc.property(keyArb, (key) => {
        const enEmployees = getMarketEmployees(enMessages as Record<string, unknown>);
        expect(enEmployees).toBeDefined();
        expect(enEmployees![key]).toBeDefined();
        expect(typeof enEmployees![key]).toBe('string');
        expect((enEmployees![key] as string).length).toBeGreaterThan(0);
      }),
      { numRuns: 100 },
    );
  });
});

const ALL_STATUSES: RecruitmentRequestStatus[] = ['open', 'paused', 'filled', 'expired', 'cancelled'];

const STATUS_KEY_MAP: Record<RecruitmentRequestStatus, string> = {
  open: 'market.employees.requestStatusOpen',
  paused: 'market.employees.requestStatusPaused',
  filled: 'market.employees.requestStatusFilled',
  expired: 'market.employees.requestStatusExpired',
  cancelled: 'market.employees.requestStatusCancelled',
};

describe('Feature: recruitment-requests-display, Property 8: English status localization', () => {
  it('t() returns non-empty english status text for all statuses', () => {
    const statusArb = fc.constantFrom(...ALL_STATUSES);

    fc.assert(
      fc.property(statusArb, (status) => {
        const keyPath = STATUS_KEY_MAP[status];
        const result = TString(enMessages as Record<string, unknown>, keyPath, keyPath);

        expect(result.length).toBeGreaterThan(0);
        expect(result).not.toBe(keyPath);
      }),
      { numRuns: 100 },
    );
  });
});
