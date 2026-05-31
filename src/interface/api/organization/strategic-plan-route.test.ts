import { describe, expect, it, vi } from 'vitest';

const requireFounderAccess = vi.hoisted(() => vi.fn());
const submitStrategicPlanJobUseCase = vi.hoisted(() => vi.fn());
const generateStrategicPlanUseCase = vi.hoisted(() => vi.fn());

vi.mock('@/interface/api/organization/founder-access', () => ({
  requireFounderAccess,
}));

vi.mock('@/application/planning/submit-strategic-plan-job', () => ({
  submitStrategicPlanJobUseCase,
}));

vi.mock('@/application/planning/generate-strategic-plan', async (importOriginal) => {
  const mod = await importOriginal<typeof import('@/application/planning/generate-strategic-plan')>();
  return {
    ...mod,
    generateStrategicPlanUseCase,
  };
});

vi.mock('@/application/planning/get-latest-strategic-plan', () => ({
  getLatestStrategicPlanUseCase: vi.fn(),
}));

import { POST } from './strategic-plan-route';

describe('strategic-plan-route POST', () => {
  it('uses async queue path by default', async () => {
    requireFounderAccess.mockResolvedValue({
      userId: 'founder-1',
      organizationId: 'org-1',
    });
    submitStrategicPlanJobUseCase.mockResolvedValue({
      status: 202,
      body: { ok: true, job: { id: 'job-1' } },
    });

    const req = new Request('http://localhost/api/organizations/org-1/strategic-plan', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ planningHorizon: '14d' }),
    });
    const res = await POST(req, { params: Promise.resolve({ organizationId: 'org-1' }) });
    const json = (await res.json()) as { ok: boolean };

    expect(res.status).toBe(202);
    expect(json.ok).toBe(true);
    expect(submitStrategicPlanJobUseCase).toHaveBeenCalledOnce();
    expect(submitStrategicPlanJobUseCase).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: 'org-1',
        planningHorizon: '14d',
        outputLocale: 'en',
      }),
    );
    expect(generateStrategicPlanUseCase).not.toHaveBeenCalled();
  });

  it('passes outputLocale zh to async submit', async () => {
    requireFounderAccess.mockResolvedValue({
      userId: 'founder-1',
      organizationId: 'org-1',
    });
    submitStrategicPlanJobUseCase.mockResolvedValue({
      status: 202,
      body: { ok: true, job: { id: 'job-1' } },
    });

    const req = new Request('http://localhost/api/organizations/org-1/strategic-plan', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ outputLocale: 'zh' }),
    });
    await POST(req, { params: Promise.resolve({ organizationId: 'org-1' }) });

    expect(submitStrategicPlanJobUseCase).toHaveBeenCalledWith(
      expect.objectContaining({ outputLocale: 'zh' }),
    );
  });

  it('uses sync path only when explicitly requested', async () => {
    requireFounderAccess.mockResolvedValue({
      userId: 'founder-1',
      organizationId: 'org-1',
    });
    generateStrategicPlanUseCase.mockResolvedValue({ id: 'plan-1' });

    const req = new Request('http://localhost/api/organizations/org-1/strategic-plan', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ mode: 'sync', planningHorizon: '7d' }),
    });
    const res = await POST(req, { params: Promise.resolve({ organizationId: 'org-1' }) });
    const json = (await res.json()) as { strategicPlan: { id: string } };

    expect(res.status).toBe(200);
    expect(json.strategicPlan.id).toBe('plan-1');
    expect(generateStrategicPlanUseCase).toHaveBeenCalledOnce();
    expect(generateStrategicPlanUseCase).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: 'org-1',
        planningHorizon: '7d',
        outputLocale: 'en',
      }),
    );
  });
});
