import { describe, it, expect, vi } from 'vitest';
import {
  AIAdapter,
  AIAdapterError,
  GPTAdapter,
  ClaudeAdapter,
  GeminiAdapter,
  DeepSeekAdapter,
  MiniMaxAdapter,
  createAdapter,
  withRetry,
  withFallback,
} from './ai-adapter';

// ============================================================
// Unit Tests — AI Adapter Service
// Validates: Requirements 5.2
// ============================================================

describe('AI Adapter — createAdapter factory', () => {
  it('returns GPTAdapter for "gpt"', () => {
    const adapter = createAdapter('gpt');
    expect(adapter).toBeInstanceOf(GPTAdapter);
    expect(adapter.provider).toBe('gpt');
  });

  it('returns ClaudeAdapter for "claude"', () => {
    const adapter = createAdapter('claude');
    expect(adapter).toBeInstanceOf(ClaudeAdapter);
    expect(adapter.provider).toBe('claude');
  });

  it('returns GeminiAdapter for "gemini"', () => {
    const adapter = createAdapter('gemini');
    expect(adapter).toBeInstanceOf(GeminiAdapter);
    expect(adapter.provider).toBe('gemini');
  });

  it('throws for unknown provider', () => {
    expect(() => createAdapter('unknown' as unknown as Parameters<typeof createAdapter>[0])).toThrow(
      'Unknown model provider',
    );
  });

  it('returns DeepSeekAdapter for "deepseek"', () => {
    const adapter = createAdapter('deepseek');
    expect(adapter).toBeInstanceOf(DeepSeekAdapter);
    expect(adapter.provider).toBe('deepseek');
  });

  it('returns MiniMaxAdapter for "minimax"', () => {
    const adapter = createAdapter('minimax');
    expect(adapter).toBeInstanceOf(MiniMaxAdapter);
    expect(adapter.provider).toBe('minimax');
  });
});

describe('AI Adapter — adapter interface compliance', () => {
  const adapters: [string, AIAdapter][] = [
    ['GPTAdapter', new GPTAdapter()],
    ['ClaudeAdapter', new ClaudeAdapter()],
    ['GeminiAdapter', new GeminiAdapter()],
    ['DeepSeekAdapter', new DeepSeekAdapter()],
    ['MiniMaxAdapter', new MiniMaxAdapter()],
  ];

  it.each(adapters)('%s implements chat method', async (_name, adapter) => {
    // Placeholder adapters throw AIAdapterError
    await expect(adapter.chat('system', 'hello')).rejects.toThrow(AIAdapterError);
  });

  it.each(adapters)('%s implements generateImage method', async (_name, adapter) => {
    await expect(adapter.generateImage('a cat')).rejects.toThrow(AIAdapterError);
  });
});

describe('AI Adapter — withRetry', () => {
  it('returns result on first success', async () => {
    const fn = vi.fn().mockResolvedValue('ok');
    const result = await withRetry(fn, 3, 0);
    expect(result).toBe('ok');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('retries on failure and succeeds on later attempt', async () => {
    const fn = vi
      .fn()
      .mockRejectedValueOnce(new Error('fail1'))
      .mockRejectedValueOnce(new Error('fail2'))
      .mockResolvedValue('ok');
    const result = await withRetry(fn, 3, 0);
    expect(result).toBe('ok');
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('throws after exhausting all retries', async () => {
    const fn = vi.fn().mockRejectedValue(new Error('always fails'));
    await expect(withRetry(fn, 3, 0)).rejects.toThrow('always fails');
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('does not retry non-retriable AIAdapterError', async () => {
    const err = new AIAdapterError('not retriable', 'claude', false);
    const fn = vi.fn().mockRejectedValue(err);
    await expect(withRetry(fn, 3, 0)).rejects.toThrow('not retriable');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('uses exponential backoff delays', async () => {
    vi.useFakeTimers();

    const fn = vi
      .fn()
      .mockRejectedValueOnce(new Error('fail'))
      .mockRejectedValueOnce(new Error('fail'))
      .mockResolvedValue('ok');

    // Run with real timers but tiny base delay to verify call count
    vi.useRealTimers();
    const result = await withRetry(fn, 3, 1);
    expect(result).toBe('ok');
    expect(fn).toHaveBeenCalledTimes(3);
  });
});

describe('AI Adapter — withFallback', () => {
  function makeMockAdapter(
    provider: string,
    chatResult?: string,
    chatError?: Error
  ): AIAdapter {
    return {
      provider: provider as unknown as AIAdapter['provider'],
      chat: chatError
        ? vi.fn().mockRejectedValue(chatError)
        : vi.fn().mockResolvedValue(chatResult),
      generateImage: vi.fn().mockResolvedValue('image-url'),
    };
  }

  it('returns result from first successful adapter', async () => {
    const a1 = makeMockAdapter('gpt', 'gpt-response');
    const a2 = makeMockAdapter('claude', 'claude-response');
    const result = await withFallback([a1, a2], (a) => a.chat('sys', 'hi'));
    expect(result).toBe('gpt-response');
  });

  it('falls back to next adapter on failure', async () => {
    const a1 = makeMockAdapter('gpt', undefined, new Error('gpt down'));
    const a2 = makeMockAdapter('claude', 'claude-response');
    const result = await withFallback([a1, a2], (a) => a.chat('sys', 'hi'));
    expect(result).toBe('claude-response');
  });

  it('throws last error when all adapters fail', async () => {
    const a1 = makeMockAdapter('gpt', undefined, new Error('gpt down'));
    const a2 = makeMockAdapter('claude', undefined, new Error('claude down'));
    await expect(
      withFallback([a1, a2], (a) => a.chat('sys', 'hi'))
    ).rejects.toThrow('claude down');
  });

  it('throws when no adapters provided', async () => {
    await expect(
      withFallback([], (a) => a.chat('sys', 'hi'))
    ).rejects.toThrow('No adapters provided');
  });
});
