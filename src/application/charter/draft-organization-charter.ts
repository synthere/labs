/**
 * @file draft-organization-charter.ts
 * @brief Turn a short user brief into a full 7-field charter draft via the configured planning LLM.
 */

import {
  createAdapter,
  withRetry,
  type ModelProvider,
} from '@/services/ai/ai-adapter';

export interface CharterDraftFields {
  vision: string;
  mission: string;
  domain: string;
  constraints: string;
  budgetPolicy: string;
  successMetrics: string;
  governancePolicy: string;
}

const FIELD_KEYS: Array<keyof CharterDraftFields> = [
  'vision',
  'mission',
  'domain',
  'constraints',
  'budgetPolicy',
  'successMetrics',
  'governancePolicy',
];

function normalizeString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * Reuse the execution plan provider selection so charter draft generation
 * lives on the same LLM lineage as downstream planning.
 */
function resolveCharterDraftProvider():
  | { provider: ModelProvider; model: string }
  | null {
  const configuredProvider = normalizeString(
    process.env.EXECUTION_PLAN_MODEL_PROVIDER,
  ).toLowerCase();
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

  if (!provider) return null;

  const configuredModel = normalizeString(process.env.EXECUTION_PLAN_MODEL);
  if (configuredModel) return { provider, model: configuredModel };

  switch (provider) {
    case 'gpt':
      return { provider, model: process.env.OPENAI_CHAT_MODEL ?? 'gpt-4o-mini' };
    case 'claude':
      return {
        provider,
        model:
          process.env.ANTHROPIC_CHAT_MODEL ?? 'claude-3-5-sonnet-20241022',
      };
    case 'gemini':
      return { provider, model: process.env.GEMINI_CHAT_MODEL ?? 'gemini-2.0-flash' };
    case 'deepseek':
      return { provider, model: process.env.DEEPSEEK_CHAT_MODEL ?? 'deepseek-chat' };
    case 'minimax':
      return { provider, model: process.env.MINIMAX_CHAT_MODEL ?? 'MiniMax-M2.7' };
  }
}

/**
 * Decide output language by looking at the user's brief.
 * If ≥15% of non-space characters are CJK, use Chinese; otherwise English.
 * This matches the product rule "output in the same language the user typed".
 */
export function detectCharterDraftLanguage(brief: string): 'en' | 'zh' {
  const text = brief.replace(/\s+/g, '');
  if (text.length === 0) return 'en';
  let cjkCount = 0;
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0;
    if (
      (code >= 0x4e00 && code <= 0x9fff) ||
      (code >= 0x3400 && code <= 0x4dbf) ||
      (code >= 0x3000 && code <= 0x303f) ||
      (code >= 0xff00 && code <= 0xffef)
    ) {
      cjkCount += 1;
    }
  }
  return cjkCount / text.length >= 0.15 ? 'zh' : 'en';
}

function extractJsonBlock(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error('Charter draft model returned an empty response');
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

function parseDraftResponse(raw: string): CharterDraftFields {
  const jsonBlock = extractJsonBlock(raw);
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonBlock);
  } catch (error) {
    throw new Error(
      `Charter draft model returned invalid JSON: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Charter draft model response is not an object');
  }
  const row = parsed as Record<string, unknown>;
  const result: Partial<CharterDraftFields> = {};
  for (const key of FIELD_KEYS) {
    const value = normalizeString(row[key]);
    if (!value) {
      throw new Error(`Charter draft model response is missing field: ${key}`);
    }
    result[key] = value;
  }
  return result as CharterDraftFields;
}

function buildDraftPrompt(input: { brief: string; outputLanguage: 'en' | 'zh' }) {
  const langName = input.outputLanguage === 'zh' ? 'Simplified Chinese' : 'English';
  const systemPrompt = [
    'You are the chief-of-staff of an autonomous AI organization.',
    'The user gives you a short brief (1-3 sentences). Draft a complete organization charter with 7 fields the downstream planner can parse.',
    `All field VALUES MUST be written in ${langName} because that is the language the user used in their brief.`,
    'Return JSON only. No markdown, commentary, or code fences.',
    'Shape (all fields required, non-empty strings):',
    JSON.stringify(
      {
        vision: 'string — 1-2 sentence long-term aspiration',
        mission: 'string — what the org produces / how it operates day to day',
        domain: 'string — the field or niche the org works in',
        constraints:
          'string — content / operational guardrails (sources, forbidden topics, style rules, schedule). Use short bullet-like sentences separated by "; "',
        budgetPolicy:
          'string — monthly credit budget + allocation percentages + per-task cap. Concrete numbers encouraged.',
        successMetrics:
          'string — quantitative goals (volume, quality, retention, cost). Concrete numbers encouraged.',
        governancePolicy:
          'string — when humans are in the loop, risk thresholds, escalation rules. Reference risk scores (0..1) and concrete triggers.',
      },
      null,
      2,
    ),
    'Rules:',
    '- Be specific and actionable; avoid vague platitudes like "be the best".',
    '- All 7 fields MUST be non-empty. If the brief is sparse, make plausible assumptions.',
    '- Numbers should be grounded (e.g. monthly credits, article counts, score thresholds) so the downstream planner can use them as inputJson.estimatedCostCredits / estimatedRiskScore.',
    `- Output language: ${langName}. Do not mix languages.`,
  ].join('\n');

  const userMessage = JSON.stringify(
    {
      brief: input.brief,
      outputLanguage: input.outputLanguage,
    },
    null,
    2,
  );
  return { systemPrompt, userMessage };
}

export async function draftOrganizationCharterUseCase(input: {
  brief: string;
}): Promise<{
  fields: CharterDraftFields;
  outputLanguage: 'en' | 'zh';
  provider: ModelProvider;
  model: string;
}> {
  const brief = normalizeString(input.brief);
  if (!brief) {
    throw new Error('Validation failed: brief is required');
  }
  if (brief.length > 2000) {
    throw new Error('Validation failed: brief must be at most 2000 characters');
  }

  const providerInfo = resolveCharterDraftProvider();
  if (!providerInfo) {
    throw new Error(
      'No LLM provider is configured. Set EXECUTION_PLAN_MODEL_PROVIDER or an API key (OPENAI_API_KEY, ANTHROPIC_API_KEY, DEEPSEEK_API_KEY, MINIMAX_API_KEY, GOOGLE_API_KEY/GEMINI_API_KEY).',
    );
  }

  const outputLanguage = detectCharterDraftLanguage(brief);
  const { systemPrompt, userMessage } = buildDraftPrompt({ brief, outputLanguage });

  const adapter = createAdapter(providerInfo.provider);
  const raw = await withRetry(
    () => adapter.chat(systemPrompt, userMessage),
    3,
    300,
  );

  const fields = parseDraftResponse(raw);

  return {
    fields,
    outputLanguage,
    provider: providerInfo.provider,
    model: providerInfo.model,
  };
}
