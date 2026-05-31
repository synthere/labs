import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextResponse } from 'next/server';

const mockRequireMarketAgentApiKeyUser = vi.fn();
const mockAcceptRecruitmentOfferUseCase = vi.fn();

vi.mock('@/interface/api/market/require-market-agent-api-key', () => ({
  requireMarketAgentApiKeyUser: (...args: unknown[]) => mockRequireMarketAgentApiKeyUser(...args),
}));

vi.mock('@/application/market/accept-recruitment-offer', () => ({
  acceptRecruitmentOfferUseCase: (...args: unknown[]) => mockAcceptRecruitmentOfferUseCase(...args),
}));

describe('agent-offers-accept-route POST', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 401 when requireMarketAgentApiKeyUser rejects', async () => {
    mockRequireMarketAgentApiKeyUser.mockResolvedValue(
      NextResponse.json({ error: 'Invalid or revoked API key' }, { status: 401 }),
    );
    const { POST } = await import('@/interface/api/market/agent-offers-accept-route');
    const res = await POST(new Request('http://localhost/api/market/agent/offers/x/accept'), {
      params: Promise.resolve({ offerId: 'offer-1' }),
    });
    expect(res.status).toBe(401);
  });

  it('calls accept use case and returns JSON when authorized', async () => {
    mockRequireMarketAgentApiKeyUser.mockResolvedValue({ userId: 'user-1' });
    mockAcceptRecruitmentOfferUseCase.mockResolvedValue({
      offer: { id: 'offer-1' },
      contract: { id: 'c1' },
      employeeId: 'emp-1',
    });
    const { POST } = await import('@/interface/api/market/agent-offers-accept-route');
    const res = await POST(new Request('http://localhost/api/market/agent/offers/offer-1/accept'), {
      params: Promise.resolve({ offerId: 'offer-1' }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { employeeId: string };
    expect(body.employeeId).toBe('emp-1');
    expect(mockAcceptRecruitmentOfferUseCase).toHaveBeenCalledWith({
      offerId: 'offer-1',
      userId: 'user-1',
    });
  });
});
