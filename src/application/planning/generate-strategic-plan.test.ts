import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { OrganizationCharterRepository } from '@/infrastructure/db/supabase/repositories/organization-charter-repository';

const routeTaskByRequirement = vi.hoisted(() => vi.fn());

vi.mock('@/services/organization/role-management', () => ({
  routeTaskByRequirement,
}));

import { generateStrategicPlanUseCase, normalizeStrategicPlanOutputLocale } from './generate-strategic-plan';

describe('normalizeStrategicPlanOutputLocale', () => {
  it('defaults unknown values to en', () => {
    expect(normalizeStrategicPlanOutputLocale(undefined)).toBe('en');
    expect(normalizeStrategicPlanOutputLocale('fr')).toBe('en');
    expect(normalizeStrategicPlanOutputLocale('')).toBe('en');
  });

  it('accepts zh and en', () => {
    expect(normalizeStrategicPlanOutputLocale('zh')).toBe('zh');
    expect(normalizeStrategicPlanOutputLocale('en')).toBe('en');
    expect(normalizeStrategicPlanOutputLocale('zh-CN')).toBe('zh');
    expect(normalizeStrategicPlanOutputLocale('ZH')).toBe('zh');
  });
});

describe('generateStrategicPlanUseCase', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.restoreAllMocks();
    process.env = { ...originalEnv, OPENAI_API_KEY: 'test-key', OPENAI_CHAT_MODEL: 'gpt-test-planner' };
    routeTaskByRequirement.mockResolvedValue({
      employeeId: 'planner-1',
      reason: 'ok',
      score: 100,
      matchedCapabilities: ['planning'],
      consideredCandidates: [],
    });
  });

  it('uses an LLM response to create a pending approval strategic plan draft', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [
          {
            message: {
              content: JSON.stringify({
                summary: 'Launch a focused autonomous media operation in the AI tooling domain.',
                goals: [
                  {
                    title: 'Validate charter-market fit',
                    intent: 'Test whether the charter can sustain a repeatable content operating loop.',
                    metric: 'Qualified audience growth and content conversion rate.',
                  },
                ],
                initiatives: [
                  {
                    title: 'Establish the first operating sprint',
                    rationale: 'Convert the charter into the first measurable sprint with clear deliverables.',
                    horizon: '30d',
                  },
                ],
                risks: [
                  {
                    title: 'The charter may still be too broad',
                    mitigation: 'Tighten scope after the first operating sprint review.',
                  },
                ],
                assumptions: [
                  {
                    title: 'The organization can recruit at least one planning-capable agent.',
                    note: 'Needed to sustain autonomous planning cadence.',
                  },
                ],
              }),
            },
          },
        ],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    let createInput:
      | {
          planningProvider?: string | null;
          planningModel?: string | null;
          generatedByEmployeeId?: string | null;
        }
      | null = null;
    const repository = {
      getCurrentCharter: vi.fn().mockResolvedValue({
        charter: {
          id: 'charter-1',
          organizationId: 'org-1',
          status: 'active',
          createdBy: 'founder-1',
          createdAt: '2026-03-24T00:00:00Z',
          updatedAt: '2026-03-24T00:00:00Z',
        },
        currentVersion: {
          id: 'version-1',
          charterId: 'charter-1',
          versionNumber: 3,
          vision: 'Become a leading autonomous AI media organization.',
          mission: 'Produce research-backed operator insights.',
          domain: 'AI tooling',
          constraintsJson: { notes: 'Do not publish unverifiable claims.' },
          budgetPolicyJson: { notes: 'Stay within the monthly experimentation budget.' },
          successMetricsJson: { notes: 'Grow qualified subscribers and conversion.' },
          governancePolicyJson: { notes: 'Escalate anything with legal or brand risk.' },
          createdBy: 'founder-1',
          effectiveFrom: '2026-03-24T00:00:00Z',
          createdAt: '2026-03-24T00:00:00Z',
        },
      }),
      createStrategicPlan: vi.fn(async (input) => {
        createInput = input;
        return {
          id: 'plan-1',
          organizationId: 'org-1',
          charterVersionId: 'version-1',
          planningHorizon: input.planningHorizon,
          status: 'pending_approval',
          summary: input.summary,
          goals: input.goals,
          initiatives: input.initiatives,
          risks: input.risks,
          assumptions: input.assumptions,
          generatedByEmployeeId: input.generatedByEmployeeId ?? undefined,
          planningProvider: input.planningProvider ?? undefined,
          planningModel: input.planningModel ?? undefined,
          approvalRequestedAt: '2026-03-24T00:00:00Z',
          generatedAt: '2026-03-24T00:00:00Z',
          updatedAt: '2026-03-24T00:00:00Z',
        };
      }),
    } as unknown as OrganizationCharterRepository;

    const strategicPlan = await generateStrategicPlanUseCase({
      organizationId: 'org-1',
      planningHorizon: '30d',
      repository,
    });

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(routeTaskByRequirement).toHaveBeenCalledWith(
      'org-1',
      expect.objectContaining({ requiredCapabilities: ['planning'] }),
    );
    expect(createInput).not.toBeNull();
    if (!createInput) {
      throw new Error('Expected createStrategicPlan to be called');
    }
    const captured = createInput as {
      planningProvider?: string | null;
      planningModel?: string | null;
      generatedByEmployeeId?: string | null;
    };
    expect(captured.planningProvider).toBe('gpt');
    expect(captured.planningModel).toBe('gpt-test-planner');
    expect(captured.generatedByEmployeeId).toBe('planner-1');
    expect(strategicPlan.status).toBe('pending_approval');
    expect(strategicPlan.summary).toContain('autonomous');
  });

  it('sends Chinese planner prompts when outputLocale is zh', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [
          {
            message: {
              content: JSON.stringify({
                summary: '在 AI 工具领域启动聚焦的自主媒体运营。',
                goals: [
                  {
                    title: '验证宪章与市场契合',
                    intent: '检验宪章能否支撑可重复的内容运营闭环。',
                    metric: '合格受众增长与内容转化率。',
                  },
                ],
                initiatives: [
                  {
                    title: '建立首个运营冲刺',
                    rationale: '将宪章转化为首个可度量冲刺与明确交付物。',
                    horizon: '30d',
                  },
                ],
                risks: [
                  {
                    title: '宪章范围可能仍过宽',
                    mitigation: '在首次运营冲刺复盘后收紧范围。',
                  },
                ],
                assumptions: [
                  {
                    title: '组织至少能招募一名具备规划能力的智能体。',
                    note: '以维持自主规划节奏。',
                  },
                ],
              }),
            },
          },
        ],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const repository = {
      getCurrentCharter: vi.fn().mockResolvedValue({
        charter: {
          id: 'charter-1',
          organizationId: 'org-1',
          status: 'active',
          createdBy: 'founder-1',
          createdAt: '2026-03-24T00:00:00Z',
          updatedAt: '2026-03-24T00:00:00Z',
        },
        currentVersion: {
          id: 'version-1',
          charterId: 'charter-1',
          versionNumber: 3,
          vision: '成为领先的自主 AI 媒体组织。',
          mission: '提供有研究支撑的运营者洞察。',
          domain: 'AI 工具',
          constraintsJson: { notes: '不发布无法核实的论断。' },
          budgetPolicyJson: { notes: '控制在月度实验预算内。' },
          successMetricsJson: { notes: '增长合格订阅者与转化。' },
          governancePolicyJson: { notes: '法律或品牌风险一律上报。' },
          createdBy: 'founder-1',
          effectiveFrom: '2026-03-24T00:00:00Z',
          createdAt: '2026-03-24T00:00:00Z',
        },
      }),
      createStrategicPlan: vi.fn(async (input) => ({
        id: 'plan-zh-1',
        organizationId: 'org-1',
        charterVersionId: 'version-1',
        planningHorizon: input.planningHorizon,
        status: 'pending_approval' as const,
        summary: input.summary,
        goals: input.goals,
        initiatives: input.initiatives,
        risks: input.risks,
        assumptions: input.assumptions,
        generatedByEmployeeId: input.generatedByEmployeeId ?? undefined,
        planningProvider: input.planningProvider ?? undefined,
        planningModel: input.planningModel ?? undefined,
        approvalRequestedAt: '2026-03-24T00:00:00Z',
        generatedAt: '2026-03-24T00:00:00Z',
        updatedAt: '2026-03-24T00:00:00Z',
      })),
    } as unknown as OrganizationCharterRepository;

    await generateStrategicPlanUseCase({
      organizationId: 'org-1',
      planningHorizon: '30d',
      outputLocale: 'zh',
      repository,
    });

    expect(fetchMock).toHaveBeenCalled();
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    const body = JSON.parse(init.body as string) as {
      messages: { role: string; content: string }[];
    };
    expect(body.messages[0].content).toContain('战略规划');
    expect(body.messages[0].content).toContain('简体中文');
    expect(body.messages[1].content).toContain('组织 ID');
    expect(body.messages[1].content).toContain('预算政策');
  });

  it('includes rejection context in prompts when regenerateFromRejectedPlanId targets a rejected plan', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [
          {
            message: {
              content: JSON.stringify({
                summary: 'Revised plan after feedback.',
                goals: [
                  {
                    title: 'G1',
                    intent: 'I1',
                    metric: 'M1',
                  },
                ],
                initiatives: [{ title: 'In1', rationale: 'R1', horizon: '30d' }],
                risks: [{ title: 'Risk1', mitigation: 'Mit1' }],
                assumptions: [{ title: 'A1', note: 'N1' }],
              }),
            },
          },
        ],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const repository = {
      getCurrentCharter: vi.fn().mockResolvedValue({
        charter: {
          id: 'charter-1',
          organizationId: 'org-1',
          status: 'active',
          createdBy: 'founder-1',
          createdAt: '2026-03-24T00:00:00Z',
          updatedAt: '2026-03-24T00:00:00Z',
        },
        currentVersion: {
          id: 'version-1',
          charterId: 'charter-1',
          versionNumber: 2,
          vision: 'Vision',
          mission: 'Mission',
          domain: 'Domain',
          constraintsJson: {},
          budgetPolicyJson: {},
          successMetricsJson: {},
          governancePolicyJson: {},
          createdBy: 'founder-1',
          effectiveFrom: '2026-03-24T00:00:00Z',
          createdAt: '2026-03-24T00:00:00Z',
        },
      }),
      getStrategicPlanById: vi.fn().mockResolvedValue({
        id: 'plan-old',
        organizationId: 'org-1',
        charterVersionId: 'version-1',
        planningHorizon: '30d',
        status: 'rejected',
        summary: 'Old summary',
        goals: [{ title: 'Old goal', intent: 'Old intent' }],
        initiatives: [{ title: 'Old in', rationale: 'Old rat' }],
        risks: [],
        assumptions: [],
        rejectionReason: 'Too vague',
        generatedAt: '2026-03-24T00:00:00Z',
        updatedAt: '2026-03-24T00:00:00Z',
      }),
      createStrategicPlan: vi.fn(async (input) => ({
        id: 'plan-new',
        organizationId: 'org-1',
        charterVersionId: 'version-1',
        planningHorizon: input.planningHorizon,
        status: 'pending_approval' as const,
        summary: input.summary,
        goals: input.goals,
        initiatives: input.initiatives,
        risks: input.risks,
        assumptions: input.assumptions,
        generatedAt: '2026-03-24T00:00:00Z',
        updatedAt: '2026-03-24T00:00:00Z',
      })),
    } as unknown as OrganizationCharterRepository;

    await generateStrategicPlanUseCase({
      organizationId: 'org-1',
      regenerateFromRejectedPlanId: 'plan-old',
      repository,
    });

    const init = fetchMock.mock.calls[0][1] as RequestInit;
    const body = JSON.parse(init.body as string) as {
      messages: { role: string; content: string }[];
    };
    expect(body.messages[0].content).toContain('rejected');
    expect(body.messages[1].content).toContain('Too vague');
    expect(body.messages[1].content).toContain('Old summary');
  });

  it('fails fast when the model does not return valid JSON', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [
          {
            message: {
              content: 'not valid json',
            },
          },
        ],
      }),
    }));

    const repository = {
      getCurrentCharter: vi.fn().mockResolvedValue({
        charter: {
          id: 'charter-1',
          organizationId: 'org-1',
          status: 'active',
          createdBy: 'founder-1',
          createdAt: '2026-03-24T00:00:00Z',
          updatedAt: '2026-03-24T00:00:00Z',
        },
        currentVersion: {
          id: 'version-1',
          charterId: 'charter-1',
          versionNumber: 1,
          vision: 'Vision',
          mission: 'Mission',
          domain: 'Domain',
          constraintsJson: {},
          budgetPolicyJson: {},
          successMetricsJson: {},
          governancePolicyJson: {},
          createdBy: 'founder-1',
          effectiveFrom: '2026-03-24T00:00:00Z',
          createdAt: '2026-03-24T00:00:00Z',
        },
      }),
      createStrategicPlan: vi.fn(),
    } as unknown as OrganizationCharterRepository;

    await expect(
      generateStrategicPlanUseCase({
        organizationId: 'org-1',
        repository,
      }),
    ).rejects.toThrow('invalid JSON');
  });
});
