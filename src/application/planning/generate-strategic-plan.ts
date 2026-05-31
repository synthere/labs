import { OrganizationCharterRepository } from '@/infrastructure/db/supabase/repositories/organization-charter-repository';
import {
  createAdapter,
  withRetry,
  type ModelProvider,
} from '@/services/ai/ai-adapter';
import { routeTaskByRequirement } from '@/services/organization/role-management';
import type {
  CharterPolicyDocument,
  StrategicPlan,
  StrategicPlanAssumption,
  StrategicPlanGoal,
  StrategicPlanInitiative,
  StrategicPlanRisk,
} from '@/types/organization-charter';

/** Locale for planner prompts and model-facing charter excerpts; JSON keys stay English. */
export type StrategicPlanOutputLocale = 'zh' | 'en';

export function normalizeStrategicPlanOutputLocale(value: unknown): StrategicPlanOutputLocale {
  if (value === 'zh' || value === 'en') {
    return value;
  }
  if (typeof value === 'string') {
    const v = value.trim().toLowerCase();
    if (v === 'zh' || v === 'zh-cn' || v === 'zh_cn') {
      return 'zh';
    }
    if (v === 'en') {
      return 'en';
    }
  }
  return 'en';
}

type LlmStrategicPlanDocument = {
  summary: string;
  goals: StrategicPlanGoal[];
  initiatives: StrategicPlanInitiative[];
  risks: StrategicPlanRisk[];
  assumptions: StrategicPlanAssumption[];
};

function serializePolicyDocument(doc: CharterPolicyDocument, locale: StrategicPlanOutputLocale): string {
  const emptyLabel = locale === 'zh' ? '（未提供）' : '(none provided)';
  if (Object.keys(doc).length === 0) {
    return emptyLabel;
  }

  const notes = doc.notes;
  if (typeof notes === 'string' && notes.trim()) {
    return notes.trim();
  }

  return JSON.stringify(doc, null, 2);
}

function normalizeString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function normalizeGoals(value: unknown): StrategicPlanGoal[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .map((item) => {
      if (!item || typeof item !== 'object') {
        return null;
      }
      const row = item as Record<string, unknown>;
      const title = normalizeString(row.title);
      const intent = normalizeString(row.intent);
      if (!title || !intent) {
        return null;
      }
      const metric = normalizeString(row.metric);
      return {
        title,
        intent,
        ...(metric ? { metric } : {}),
      };
    })
    .filter((item): item is StrategicPlanGoal => item !== null);
}

function normalizeInitiatives(value: unknown): StrategicPlanInitiative[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .map((item) => {
      if (!item || typeof item !== 'object') {
        return null;
      }
      const row = item as Record<string, unknown>;
      const title = normalizeString(row.title);
      const rationale = normalizeString(row.rationale);
      if (!title || !rationale) {
        return null;
      }
      const horizon = normalizeString(row.horizon);
      return {
        title,
        rationale,
        ...(horizon ? { horizon } : {}),
      };
    })
    .filter((item): item is StrategicPlanInitiative => item !== null);
}

function normalizeRisks(value: unknown): StrategicPlanRisk[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .map((item) => {
      if (!item || typeof item !== 'object') {
        return null;
      }
      const row = item as Record<string, unknown>;
      const title = normalizeString(row.title);
      if (!title) {
        return null;
      }
      const mitigation = normalizeString(row.mitigation);
      return {
        title,
        ...(mitigation ? { mitigation } : {}),
      };
    })
    .filter((item): item is StrategicPlanRisk => item !== null);
}

function normalizeAssumptions(value: unknown): StrategicPlanAssumption[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .map((item) => {
      if (!item || typeof item !== 'object') {
        return null;
      }
      const row = item as Record<string, unknown>;
      const title = normalizeString(row.title);
      if (!title) {
        return null;
      }
      const note = normalizeString(row.note);
      return {
        title,
        ...(note ? { note } : {}),
      };
    })
    .filter((item): item is StrategicPlanAssumption => item !== null);
}

function extractJsonBlock(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error('Strategic planning model returned an empty response');
  }

  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) {
    return fenced[1].trim();
  }

  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start >= 0 && end > start) {
    return trimmed.slice(start, end + 1);
  }

  return trimmed;
}

function parseStrategicPlanResponse(raw: string): LlmStrategicPlanDocument {
  const jsonBlock = extractJsonBlock(raw);
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonBlock);
  } catch (error) {
    throw new Error(
      `Strategic planning model returned invalid JSON: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Strategic planning model must return a JSON object');
  }

  const row = parsed as Record<string, unknown>;
  const summary = normalizeString(row.summary);
  const goals = normalizeGoals(row.goals);
  const initiatives = normalizeInitiatives(row.initiatives);
  const risks = normalizeRisks(row.risks);
  const assumptions = normalizeAssumptions(row.assumptions);

  if (!summary) {
    throw new Error('Strategic planning model returned an empty summary');
  }
  if (goals.length === 0) {
    throw new Error('Strategic planning model must return at least one goal');
  }
  if (initiatives.length === 0) {
    throw new Error('Strategic planning model must return at least one initiative');
  }

  return {
    summary,
    goals,
    initiatives,
    risks,
    assumptions,
  };
}

function resolvePlanningProvider(): {
  provider: ModelProvider;
  model: string;
} {
  const configuredProvider = normalizeString(process.env.STRATEGIC_PLAN_MODEL_PROVIDER).toLowerCase();
  const provider =
    configuredProvider === 'gpt' ||
    configuredProvider === 'claude' ||
    configuredProvider === 'gemini' ||
    configuredProvider === 'deepseek' ||
    configuredProvider === 'minimax'
      ? (configuredProvider as ModelProvider)
      : process.env.OPENAI_API_KEY
        ? 'gpt'
        : process.env.ANTHROPIC_API_KEY
          ? 'claude'
          : process.env.DEEPSEEK_API_KEY
            ? 'deepseek'
            : process.env.MINIMAX_API_KEY
              ? 'minimax'
              : process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY
                ? 'gemini'
                : null;

  if (!provider) {
    throw new Error(
      'Strategic planning requires an LLM. Configure STRATEGIC_PLAN_MODEL_PROVIDER or one of OPENAI_API_KEY / ANTHROPIC_API_KEY / DEEPSEEK_API_KEY / MINIMAX_API_KEY / GOOGLE_API_KEY.',
    );
  }

  const configuredModel = normalizeString(process.env.STRATEGIC_PLAN_MODEL);
  if (configuredModel) {
    return { provider, model: configuredModel };
  }

  switch (provider) {
    case 'gpt':
      return { provider, model: process.env.OPENAI_CHAT_MODEL ?? 'gpt-4o-mini' };
    case 'claude':
      return { provider, model: process.env.ANTHROPIC_CHAT_MODEL ?? 'claude-3-5-sonnet-20241022' };
    case 'gemini':
      return { provider, model: process.env.GEMINI_CHAT_MODEL ?? 'gemini-2.0-flash' };
    case 'deepseek':
      return { provider, model: process.env.DEEPSEEK_CHAT_MODEL ?? 'deepseek-chat' };
    case 'minimax':
      return { provider, model: process.env.MINIMAX_CHAT_MODEL ?? 'MiniMax-M2.7' };
  }
}

const STRATEGIC_PLAN_JSON_SCHEMA = JSON.stringify(
  {
    summary: 'string',
    goals: [{ title: 'string', intent: 'string', metric: 'string' }],
    initiatives: [{ title: 'string', rationale: 'string', horizon: 'string' }],
    risks: [{ title: 'string', mitigation: 'string' }],
    assumptions: [{ title: 'string', note: 'string' }],
  },
  null,
  2,
);

export function serializeStrategicPlanBodyForRevisionPrompt(plan: StrategicPlan): string {
  return JSON.stringify(
    {
      summary: plan.summary,
      goals: plan.goals,
      initiatives: plan.initiatives,
      risks: plan.risks,
      assumptions: plan.assumptions,
    },
    null,
    2,
  );
}

function buildPlanningPrompt(input: {
  organizationId: string;
  planningHorizon: string;
  versionNumber: number;
  vision: string;
  mission: string;
  domain: string;
  constraints: string;
  budgetPolicy: string;
  successMetrics: string;
  governancePolicy: string;
  outputLocale: StrategicPlanOutputLocale;
  revisionContext?: { rejectionReason: string; previousPlanJson: string };
}): { systemPrompt: string; userMessage: string } {
  const notProvided = input.outputLocale === 'zh' ? '（未提供）' : '(not provided)';
  const rev = input.revisionContext;

  if (input.outputLocale === 'zh') {
    const systemPrompt = [
      '你是自主型 AI 组织的战略规划角色。',
      '你的任务：基于组织宪章（Charter）生成可执行的战略计划草案，供创始人审批。',
      '必须忠实于宪章内容，不得编造与宪章相矛盾的目标、约束或治理规则。',
      rev
        ? '创始人已拒绝上一版草案并给出理由。请在遵守宪章的前提下输出一版新的修订草案，针对反馈改进；若反馈与宪章冲突，以宪章为准。'
        : '',
      '只输出 JSON，不要 markdown、解释说明或代码围栏。',
      'JSON 的键名必须与下列 schema 完全一致（使用英文键名）；所有字符串取值必须使用简体中文（summary、title、intent、metric、rationale、horizon、mitigation、note 等）。',
      'JSON schema 如下：',
      STRATEGIC_PLAN_JSON_SCHEMA,
      '要求：',
      '- 计划要具体、连贯，并与宪章高度相关。',
      '- 包含 3 至 5 个目标（goals）。',
      '- 包含 3 至 6 个举措（initiatives）。',
      '- 包含 2 至 5 条风险及缓解措施（risks）。',
      '- 包含 2 至 5 条假设（assumptions）。',
      '- 避免空洞套话。',
      '- 这是待创始人审批的草案，不是最终已批准计划。',
    ]
      .filter(Boolean)
      .join('\n');

    const userMessageParts = [
      `组织 ID：${input.organizationId}`,
      `宪章版本：${input.versionNumber}`,
      `规划周期：${input.planningHorizon}`,
      `愿景：\n${input.vision || notProvided}`,
      `使命：\n${input.mission || notProvided}`,
      `领域：\n${input.domain || notProvided}`,
      `约束：\n${input.constraints}`,
      `预算政策：\n${input.budgetPolicy}`,
      `成功指标：\n${input.successMetrics}`,
      `治理政策：\n${input.governancePolicy}`,
    ];
    if (rev) {
      userMessageParts.push(
        `创始人拒绝理由：\n${rev.rejectionReason.trim() || notProvided}`,
        `上一版草案（仅作修订参考，与宪章冲突时以宪章为准）：\n${rev.previousPlanJson}`,
      );
    }
    userMessageParts.push('请立即生成战略计划草案。');
    const userMessage = userMessageParts.join('\n\n');

    return { systemPrompt, userMessage };
  }

  const systemPrompt = [
    'You are the strategic planning mind of an autonomous AI organization.',
    'Your job is to turn the organization charter into an actionable strategic plan draft for founder approval.',
    'Use the charter faithfully. Do not invent contradictory goals, constraints, or governance rules.',
    rev
      ? 'The founder rejected the previous draft and provided feedback. Produce a revised draft that addresses the feedback while staying charter-consistent; if feedback conflicts with the charter, follow the charter.'
      : '',
    'Return JSON only. Do not include markdown, commentary, or code fences.',
    'Keep JSON keys exactly as in the schema below; all string values must be in English.',
    'The JSON schema is:',
    STRATEGIC_PLAN_JSON_SCHEMA,
    'Requirements:',
    '- Make the plan concrete, coherent, and specific to the charter.',
    '- Include 3 to 5 goals.',
    '- Include 3 to 6 initiatives.',
    '- Include 2 to 5 risks with mitigation.',
    '- Include 2 to 5 assumptions.',
    '- Avoid generic filler language.',
    '- This is a draft for founder approval, not a final approved plan.',
  ]
    .filter(Boolean)
    .join('\n');

  const userMessageParts = [
    `Organization ID: ${input.organizationId}`,
    `Charter version: ${input.versionNumber}`,
    `Planning horizon: ${input.planningHorizon}`,
    `Vision:\n${input.vision || notProvided}`,
    `Mission:\n${input.mission || notProvided}`,
    `Domain:\n${input.domain || notProvided}`,
    `Constraints:\n${input.constraints}`,
    `Budget policy:\n${input.budgetPolicy}`,
    `Success metrics:\n${input.successMetrics}`,
    `Governance policy:\n${input.governancePolicy}`,
  ];
  if (rev) {
    userMessageParts.push(
      `Founder rejection feedback:\n${rev.rejectionReason.trim() || notProvided}`,
      `Previous draft (for revision context only; charter wins on conflict):\n${rev.previousPlanJson}`,
    );
  }
  userMessageParts.push('Generate the strategic plan draft now.');
  const userMessage = userMessageParts.join('\n\n');

  return { systemPrompt, userMessage };
}

async function resolvePlanningAgentId(
  organizationId: string,
  generatedByEmployeeId?: string | null,
): Promise<string | null> {
  if (generatedByEmployeeId && generatedByEmployeeId.trim()) {
    return generatedByEmployeeId.trim();
  }

  const decision = await routeTaskByRequirement(organizationId, {
    requiredCapabilities: ['planning'],
    optionalCapabilities: ['strategy'],
  });
  return decision.employeeId ?? null;
}

export async function generateStrategicPlanUseCase(input: {
  organizationId: string;
  planningHorizon?: string;
  generatedByEmployeeId?: string | null;
  outputLocale?: StrategicPlanOutputLocale;
  regenerateFromRejectedPlanId?: string;
  repository?: OrganizationCharterRepository;
}): Promise<StrategicPlan> {
  const organizationId = input.organizationId.trim();
  if (!organizationId) {
    throw new Error('Validation failed: organizationId is required');
  }

  const outputLocale = input.outputLocale ?? 'en';

  const repository = input.repository ?? new OrganizationCharterRepository();
  const snapshot = await repository.getCurrentCharter(organizationId);
  if (!snapshot || !snapshot.currentVersion) {
    throw new Error('Cannot generate strategic plan without an active organization charter');
  }

  const version = snapshot.currentVersion;
  const planningHorizon = (input.planningHorizon ?? '30d').trim() || '30d';

  let revisionContext: { rejectionReason: string; previousPlanJson: string } | undefined;
  const rejectedPlanId = input.regenerateFromRejectedPlanId?.trim();
  if (rejectedPlanId) {
    const rejectedPlan = await repository.getStrategicPlanById(rejectedPlanId);
    if (!rejectedPlan || rejectedPlan.organizationId !== organizationId) {
      throw new Error('Strategic plan not found for regeneration');
    }
    if (rejectedPlan.status !== 'rejected') {
      throw new Error('Regeneration context requires a rejected strategic plan');
    }
    revisionContext = {
      rejectionReason: rejectedPlan.rejectionReason ?? '',
      previousPlanJson: serializeStrategicPlanBodyForRevisionPrompt(rejectedPlan),
    };
  }

  const { provider, model } = resolvePlanningProvider();
  const adapter = createAdapter(provider);
  const { systemPrompt, userMessage } = buildPlanningPrompt({
    organizationId,
    planningHorizon,
    versionNumber: version.versionNumber,
    vision: version.vision,
    mission: version.mission,
    domain: version.domain,
    constraints: serializePolicyDocument(version.constraintsJson, outputLocale),
    budgetPolicy: serializePolicyDocument(version.budgetPolicyJson, outputLocale),
    successMetrics: serializePolicyDocument(version.successMetricsJson, outputLocale),
    governancePolicy: serializePolicyDocument(version.governancePolicyJson, outputLocale),
    outputLocale,
    revisionContext,
  });

  const rawPlan = await withRetry(() => adapter.chat(systemPrompt, userMessage), 3, 300);
  const plan = parseStrategicPlanResponse(rawPlan);
  const planningAgentId = await resolvePlanningAgentId(organizationId, input.generatedByEmployeeId);

  return repository.createStrategicPlan({
    organizationId,
    charterVersionId: version.id,
    planningHorizon,
    summary: plan.summary,
    goals: plan.goals,
    initiatives: plan.initiatives,
    risks: plan.risks,
    assumptions: plan.assumptions,
    generatedByEmployeeId: planningAgentId,
    planningProvider: provider,
    planningModel: model,
  });
}
