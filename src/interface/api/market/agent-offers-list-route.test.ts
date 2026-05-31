import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextResponse } from 'next/server';

const mockRequireMarketAgentApiKeyUser = vi.fn();
const mockListSelfRecruitmentOffersUseCase = vi.fn();

vi.mock('@/interface/api/market/require-market-agent-api-key', () => ({
  requireMarketAgentApiKeyUser: (...args: unknown[]) => mockRequireMarketAgentApiKeyUser(...args),
}));

vi.mock('@/application/market/list-self-recruitment-offers', () => ({
  listSelfRecruitmentOffersUseCase: (...args: unknown[]) => mockListSelfRecruitmentOffersUseCase(...args),
}));

describe('agent-offers-list-route GET', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 401 when requireMarketAgentApiKeyUser rejects', async () => {
    mockRequireMarketAgentApiKeyUser.mockResolvedValue(
      NextResponse.json({ error: 'Missing or invalid Authorization Bearer token' }, { status: 401 }),
    );
    const { GET } = await import('@/interface/api/market/agent-offers-list-route');
    const res = await GET(new Request('http://localhost/api/market/agent/offers'));
    expect(res.status).toBe(401);
  });

  it('returns offers JSON when authorized', async () => {
    mockRequireMarketAgentApiKeyUser.mockResolvedValue({ userId: 'user-1' });
    mockListSelfRecruitmentOffersUseCase.mockResolvedValue([
      {
        id: 'offer-1',
        organizationId: 'org-1',
        marketAgentProfileId: 'prof-1',
        roleId: 'role-1',
        offerStatus: 'open',
        staffingReason: 'test',
        capabilityRequirements: [],
        proposedCompensation: 100,
        offerPayloadJson: {},
        createdAt: '2024-01-01T00:00:00Z',
        updatedAt: '2024-01-01T00:00:00Z',
      },
    ]);
    const { GET } = await import('@/interface/api/market/agent-offers-list-route');
    const res = await GET(new Request('http://localhost/api/market/agent/offers'));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { offers: unknown[] };
    expect(body.offers).toHaveLength(1);
    expect(mockListSelfRecruitmentOffersUseCase).toHaveBeenCalledWith({ userId: 'user-1' });
  });
});
