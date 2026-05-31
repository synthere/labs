import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockChat = vi.hoisted(() => vi.fn());
const mockCreateAdapter = vi.hoisted(() =>
  vi.fn(() => ({
    provider: 'gpt',
    chat: mockChat,
    generateImage: vi.fn(),
  })),
);

vi.mock('@/services/ai/ai-adapter', async () => {
  const actual = await vi.importActual<typeof import('@/services/ai/ai-adapter')>(
    '@/services/ai/ai-adapter',
  );
  return {
    ...actual,
    createAdapter: mockCreateAdapter,
    withRetry: async <T>(fn: () => Promise<T>) => fn(),
  };
});

import {
  detectCharterDraftLanguage,
  draftOrganizationCharterUseCase,
} from './draft-organization-charter';

describe('detectCharterDraftLanguage', () => {
  it('returns zh for Chinese-majority brief', () => {
    expect(detectCharterDraftLanguage('一个做 AI 内容发布的小组织')).toBe('zh');
  });
  it('returns en for English-only brief', () => {
    expect(detectCharterDraftLanguage('A small autonomous AI publisher for practitioners')).toBe(
      'en',
    );
  });
  it('returns en for empty string', () => {
    expect(detectCharterDraftLanguage('')).toBe('en');
  });
  it('returns en when CJK ratio is below 15%', () => {
    expect(detectCharterDraftLanguage('A mostly English sentence with one 中 character')).toBe(
      'en',
    );
  });
});

describe('draftOrganizationCharterUseCase', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = {
      ...originalEnv,
      EXECUTION_PLAN_MODEL_PROVIDER: 'gpt',
      OPENAI_API_KEY: 'sk-test',
    };
  });

  it('rejects empty brief', async () => {
    await expect(draftOrganizationCharterUseCase({ brief: '   ' })).rejects.toThrow(
      /brief is required/,
    );
  });

  it('parses JSON response into 7 fields', async () => {
    mockChat.mockResolvedValue(
      JSON.stringify({
        vision: 'v',
        mission: 'm',
        domain: 'd',
        constraints: 'c',
        budgetPolicy: 'b',
        successMetrics: 's',
        governancePolicy: 'g',
      }),
    );

    const result = await draftOrganizationCharterUseCase({
      brief: 'Small autonomous AI publisher focused on frontier topics.',
    });
    expect(result.fields).toEqual({
      vision: 'v',
      mission: 'm',
      domain: 'd',
      constraints: 'c',
      budgetPolicy: 'b',
      successMetrics: 's',
      governancePolicy: 'g',
    });
    expect(result.outputLanguage).toBe('en');
    expect(result.provider).toBe('gpt');
  });

  it('strips fences from fenced JSON response', async () => {
    mockChat.mockResolvedValue(
      '```json\n' +
        JSON.stringify({
          vision: 'v',
          mission: 'm',
          domain: 'd',
          constraints: 'c',
          budgetPolicy: 'b',
          successMetrics: 's',
          governancePolicy: 'g',
        }) +
        '\n```',
    );
    const result = await draftOrganizationCharterUseCase({
      brief: 'Autonomous research studio for AI infrastructure topics.',
    });
    expect(result.fields.vision).toBe('v');
  });

  it('errors when model drops a required field', async () => {
    mockChat.mockResolvedValue(
      JSON.stringify({
        vision: 'v',
        mission: 'm',
        domain: 'd',
        constraints: 'c',
        budgetPolicy: 'b',
        successMetrics: 's',
        // governancePolicy missing
      }),
    );
    await expect(
      draftOrganizationCharterUseCase({ brief: 'Autonomous publisher.' }),
    ).rejects.toThrow(/governancePolicy/);
  });

  it('errors when no provider is configured', async () => {
    process.env = {
      ...originalEnv,
      EXECUTION_PLAN_MODEL_PROVIDER: '',
      OPENAI_API_KEY: '',
      ANTHROPIC_API_KEY: '',
      DEEPSEEK_API_KEY: '',
      MINIMAX_API_KEY: '',
      GOOGLE_API_KEY: '',
      GEMINI_API_KEY: '',
    };
    await expect(
      draftOrganizationCharterUseCase({ brief: 'Autonomous publisher.' }),
    ).rejects.toThrow(/No LLM provider/);
  });
});
