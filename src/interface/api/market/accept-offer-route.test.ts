import { describe, expect, it } from 'vitest';

describe('accept-offer-route POST (session deprecated)', () => {
  it('returns 403 and does not accept via browser session', async () => {
    const { POST } = await import('@/interface/api/market/accept-offer-route');
    const res = await POST();
    expect(res.status).toBe(403);
    const body = (await res.json()) as { error: string };
    expect(body.error).toContain('agent/offers');
  });
});
