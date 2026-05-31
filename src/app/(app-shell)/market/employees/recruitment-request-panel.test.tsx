// ============================================================
// Unit Tests — Edge Cases
// Feature: recruitment-requests-display
// Validates: Requirements 1.3, 1.4, 2.3, 4.3
// ============================================================

import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { RecruitmentRequest } from '@/types/market';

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

import { RecruitmentRequestPanel, RequestCard } from './market-employees-page-client';

const mockT = (key: string) => `[${key}]`;

function makeRequest(overrides: Partial<RecruitmentRequest> = {}): RecruitmentRequest {
  return {
    id: 'req-1',
    organizationId: 'org-1',
    roleId: 'role-1',
    staffingReason: 'Need more agents',
    capabilityRequirements: ['research'],
    requestStatus: 'open',
    payloadJson: {},
    createdAt: '2025-01-01T00:00:00Z',
    updatedAt: '2025-01-01T00:00:00Z',
    ...overrides,
  };
}

describe('RecruitmentRequestPanel edge cases', () => {
  it('renders EmptyState when request list is empty', () => {
    const html = renderToStaticMarkup(
      React.createElement(RecruitmentRequestPanel, {
        requests: [],
        roleNameMap: new Map(),
        loading: false,
        t: mockT,
      }),
    );
    expect(html).toContain('[market.employees.noRecruitmentRequestsYet]');
    expect(html).not.toContain('data-testid="request-card"');
  });

  it('renders Skeleton when loading', () => {
    const html = renderToStaticMarkup(
      React.createElement(RecruitmentRequestPanel, {
        requests: [],
        roleNameMap: new Map(),
        loading: true,
        t: mockT,
      }),
    );
    expect(html).toContain('data-testid="request-panel-skeleton"');
    expect(html).not.toContain('data-testid="request-card"');
  });
});

describe('RequestCard edge cases', () => {
  it('shows roleId fallback when roleId is not in roleNameMap', () => {
    const request = makeRequest({ roleId: 'unknown-role-uuid' });
    const html = renderToStaticMarkup(
      React.createElement(RequestCard, {
        request,
        roleNameMap: new Map(),
        t: mockT,
      }),
    );
    expect(html).toContain('unknown-role-uuid');
  });

  it('shows role name when roleId is in roleNameMap', () => {
    const request = makeRequest({ roleId: 'role-abc' });
    const roleNameMap = new Map([['role-abc', 'Senior Researcher']]);
    const html = renderToStaticMarkup(
      React.createElement(RequestCard, {
        request,
        roleNameMap,
        t: mockT,
      }),
    );
    expect(html).toContain('Senior Researcher');
    expect(html).not.toContain('role-abc');
  });
});
