// ============================================================
// AI Adapter Service — Multi-Model Support with Retry & Fallback
// Requirements: 5.2
// ============================================================

export type ModelProvider = 'gpt' | 'claude' | 'gemini' | 'deepseek' | 'minimax';

// Unified AI adapter interface
export interface AIAdapter {
  readonly provider: ModelProvider;
  chat(systemPrompt: string, userMessage: string): Promise<string>;
  generateImage(prompt: string): Promise<string>;
}

// Error thrown by AI adapters
export class AIAdapterError extends Error {
  constructor(
    message: string,
    public readonly provider: ModelProvider,
    public readonly retriable: boolean = true,
  ) {
    super(message);
    this.name = 'AIAdapterError';
  }
}

// ---- GPT Adapter ----

export class GPTAdapter implements AIAdapter {
  readonly provider: ModelProvider = 'gpt';

  async chat(systemPrompt: string, userMessage: string): Promise<string> {
    const key = process.env.OPENAI_API_KEY;
    if (!key) {
      throw new AIAdapterError(
        'GPT API not configured — provide OPENAI_API_KEY',
        'gpt',
      );
    }
    const model = process.env.OPENAI_CHAT_MODEL ?? 'gpt-4o-mini';
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userMessage },
        ],
      }),
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new AIAdapterError(
        `OpenAI chat error: ${res.status} ${errText}`,
        'gpt',
        res.status >= 500 || res.status === 429,
      );
    }
    const data = (await res.json()) as {
      choices?: { message?: { content?: string | null } }[];
    };
    const text = data.choices?.[0]?.message?.content;
    if (text === undefined || text === null || text === '') {
      throw new AIAdapterError('OpenAI empty chat response', 'gpt', false);
    }
    return text;
  }

  async generateImage(prompt: string): Promise<string> {
    const key = process.env.OPENAI_API_KEY;
    if (!key) {
      throw new AIAdapterError(
        'GPT image API not configured — provide OPENAI_API_KEY',
        'gpt',
      );
    }
    const model = process.env.OPENAI_IMAGE_MODEL ?? 'dall-e-3';
    const res = await fetch('https://api.openai.com/v1/images/generations', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model,
        prompt,
        n: 1,
        size: '1024x1024',
        response_format: 'url',
      }),
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new AIAdapterError(
        `OpenAI image error: ${res.status} ${errText}`,
        'gpt',
        res.status >= 500 || res.status === 429,
      );
    }
    const data = (await res.json()) as {
      data?: { url?: string }[];
    };
    const url = data.data?.[0]?.url;
    if (!url) {
      throw new AIAdapterError('OpenAI image response missing url', 'gpt', false);
    }
    return url;
  }
}

// ---- Claude Adapter ----

export class ClaudeAdapter implements AIAdapter {
  readonly provider: ModelProvider = 'claude';

  async chat(systemPrompt: string, userMessage: string): Promise<string> {
    const key = process.env.ANTHROPIC_API_KEY;
    if (!key) {
      throw new AIAdapterError(
        'Claude API not configured — provide ANTHROPIC_API_KEY',
        'claude',
      );
    }
    const model = process.env.ANTHROPIC_CHAT_MODEL ?? 'claude-3-5-sonnet-20241022';
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model,
        max_tokens: 8192,
        system: systemPrompt,
        messages: [{ role: 'user', content: userMessage }],
      }),
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new AIAdapterError(
        `Anthropic chat error: ${res.status} ${errText}`,
        'claude',
        res.status >= 500 || res.status === 429,
      );
    }
    const data = (await res.json()) as {
      content?: { type: string; text?: string }[];
    };
    const block = data.content?.find((c) => c.type === 'text');
    const text = block?.text;
    if (text === undefined || text === '') {
      throw new AIAdapterError('Anthropic empty chat response', 'claude', false);
    }
    return text;
  }

  async generateImage(prompt: string): Promise<string> {
    void prompt;
    throw new AIAdapterError(
      'Claude does not support image generation in this adapter',
      'claude',
      false,
    );
  }
}

// ---- Gemini Adapter ----

export class GeminiAdapter implements AIAdapter {
  readonly provider: ModelProvider = 'gemini';

  async chat(systemPrompt: string, userMessage: string): Promise<string> {
    const key = process.env.GOOGLE_API_KEY ?? process.env.GEMINI_API_KEY;
    if (!key) {
      throw new AIAdapterError(
        'Gemini API not configured — provide GOOGLE_API_KEY or GEMINI_API_KEY',
        'gemini',
      );
    }
    const model = process.env.GEMINI_CHAT_MODEL ?? 'gemini-2.0-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: systemPrompt }],
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: userMessage }],
          },
        ],
      }),
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new AIAdapterError(
        `Gemini chat error: ${res.status} ${errText}`,
        'gemini',
        res.status >= 500 || res.status === 429,
      );
    }
    const data = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const parts = data.candidates?.[0]?.content?.parts;
    const text = parts?.map((p) => p.text ?? '').join('') ?? '';
    if (text === '') {
      throw new AIAdapterError('Gemini empty chat response', 'gemini', false);
    }
    return text;
  }

  async generateImage(prompt: string): Promise<string> {
    void prompt;
    throw new AIAdapterError(
      'Gemini text models do not expose a single stable image endpoint here. Assign a `gpt` provider to the visual role, use a market-agent A2A connector, or extend this adapter for your Imagen/Vertex setup.',
      'gemini',
      false,
    );
  }
}

// ---- DeepSeek Adapter ----

export class DeepSeekAdapter implements AIAdapter {
  readonly provider: ModelProvider = 'deepseek';

  async chat(systemPrompt: string, userMessage: string): Promise<string> {
    const key = process.env.DEEPSEEK_API_KEY;
    if (!key) {
      throw new AIAdapterError(
        'DeepSeek API not configured — provide DEEPSEEK_API_KEY',
        'deepseek',
      );
    }

    const baseUrl = (process.env.DEEPSEEK_BASE_URL ?? 'https://api.deepseek.com').trim().replace(/\/+$/, '');
    const model = process.env.DEEPSEEK_CHAT_MODEL ?? 'deepseek-chat';

    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userMessage },
        ],
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new AIAdapterError(
        `DeepSeek chat error: ${res.status} ${errText}`,
        'deepseek',
        res.status >= 500 || res.status === 429,
      );
    }

    const data = (await res.json()) as {
      choices?: { message?: { content?: string | null } }[];
    };
    const text = data.choices?.[0]?.message?.content;
    if (text === undefined || text === null || text === '') {
      throw new AIAdapterError('DeepSeek empty chat response', 'deepseek', false);
    }
    return text;
  }

  async generateImage(prompt: string): Promise<string> {
    void prompt;
    throw new AIAdapterError(
      'DeepSeek does not support image generation via this adapter. Use a GPT provider for visual or market-agent.',
      'deepseek',
      false,
    );
  }
}

// ---- MiniMax Adapter ----

export class MiniMaxAdapter implements AIAdapter {
  readonly provider: ModelProvider = 'minimax';

  async chat(systemPrompt: string, userMessage: string): Promise<string> {
    const key = process.env.MINIMAX_API_KEY;
    if (!key) {
      throw new AIAdapterError(
        'MiniMax API not configured — provide MINIMAX_API_KEY',
        'minimax',
      );
    }

    const baseUrl = (process.env.MINIMAX_BASE_URL ?? 'https://api.minimax.chat')
      .trim()
      .replace(/\/+$/, '');
    const model = process.env.MINIMAX_CHAT_MODEL ?? 'MiniMax-M2.7';

    // MiniMax exposes an Anthropic-compatible /v1/messages endpoint
    const res = await fetch(`${baseUrl}/v1/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model,
        max_tokens: 8192,
        system: systemPrompt,
        messages: [{ role: 'user', content: userMessage }],
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new AIAdapterError(
        `MiniMax chat error: ${res.status} ${errText}`,
        'minimax',
        res.status >= 500 || res.status === 429,
      );
    }

    const data = (await res.json()) as {
      content?: { type: string; text?: string }[];
    };
    const block = data.content?.find((c) => c.type === 'text');
    const text = block?.text;
    if (text === undefined || text === '') {
      throw new AIAdapterError('MiniMax empty chat response', 'minimax', false);
    }
    return text;
  }

  async generateImage(prompt: string): Promise<string> {
    void prompt;
    throw new AIAdapterError(
      'MiniMax does not support image generation via this adapter. Use a GPT provider for visual or market-agent.',
      'minimax',
      false,
    );
  }
}

// ---- Factory ----

export function createAdapter(provider: ModelProvider): AIAdapter {
  switch (provider) {
    case 'gpt':
      return new GPTAdapter();
    case 'claude':
      return new ClaudeAdapter();
    case 'gemini':
      return new GeminiAdapter();
    case 'deepseek':
      return new DeepSeekAdapter();
    case 'minimax':
      return new MiniMaxAdapter();
    default: {
      const _exhaustive: never = provider;
      throw new Error(`Unknown model provider: ${_exhaustive}`);
    }
  }
}

// ---- Retry with exponential backoff ----

export async function withRetry<T>(
  fn: () => Promise<T>,
  maxRetries: number = 3,
  baseDelayMs: number = 200,
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      // If the error is explicitly non-retriable, bail immediately
      if (err instanceof AIAdapterError && !err.retriable) {
        throw err;
      }
      if (attempt < maxRetries - 1) {
        const delay = baseDelayMs * Math.pow(2, attempt);
        await sleep(delay);
      }
    }
  }
  throw lastError;
}

// ---- Fallback across multiple adapters ----

export async function withFallback(
  adapters: AIAdapter[],
  operation: (adapter: AIAdapter) => Promise<string>,
): Promise<string> {
  if (adapters.length === 0) {
    throw new Error('No adapters provided for fallback');
  }

  let lastError: unknown;
  for (const adapter of adapters) {
    try {
      return await operation(adapter);
    } catch (err) {
      lastError = err;
      // continue to next adapter
    }
  }
  throw lastError;
}

// ---- Helpers ----

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
