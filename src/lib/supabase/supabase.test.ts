import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock @supabase/ssr (both createBrowserClient and createServerClient)
const mockCreateBrowserClient = vi.fn().mockReturnValue({ from: vi.fn() });
const mockCreateServerClient = vi.fn().mockReturnValue({ from: vi.fn() });
vi.mock('@supabase/ssr', () => ({
  createBrowserClient: mockCreateBrowserClient,
  createServerClient: mockCreateServerClient,
}));

// Mock next/headers
const mockCookieStore = {
  getAll: vi.fn().mockReturnValue([]),
  set: vi.fn(),
};
vi.mock('next/headers', () => ({
  cookies: vi.fn().mockResolvedValue(mockCookieStore),
}));

describe('Supabase client configuration', () => {
  beforeEach(() => {
    vi.resetModules();
    delete process.env.NEXT_PUBLIC_DATA_PROVIDER;
    delete process.env.DATA_PROVIDER;
    mockCreateBrowserClient.mockClear();
    mockCreateBrowserClient.mockReturnValue({ from: vi.fn() });
    mockCreateServerClient.mockClear();
    mockCreateServerClient.mockReturnValue({ from: vi.fn() });
  });

  it('client.ts exports a supabase instance created with createBrowserClient', async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'test-anon-key';

    const { supabase, getBrowserSupabase } = await import('./client');

    expect(supabase).toBeDefined();
    expect(getBrowserSupabase()).toBe(supabase);
    expect(mockCreateBrowserClient).toHaveBeenCalledWith(
      'https://test.supabase.co',
      'test-anon-key',
    );
  });

  it('uses local-mode browser client without createBrowserClient when NEXT_PUBLIC_DATA_PROVIDER is local', async () => {
    process.env.NEXT_PUBLIC_DATA_PROVIDER = 'local';

    const { supabase } = await import('./client');

    expect(mockCreateBrowserClient).not.toHaveBeenCalled();
    expect(supabase.from).toBeDefined();
    expect(supabase.auth.signInWithPassword).toBeDefined();
  });

  it('server.ts exports createSupabaseServer that creates a cookie-based client', async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'test-anon-key';

    const { createSupabaseServer } = await import('./server');

    expect(createSupabaseServer).toBeDefined();
    expect(typeof createSupabaseServer).toBe('function');

    const client = await createSupabaseServer();
    expect(client).toBeDefined();
    expect(mockCreateServerClient).toHaveBeenCalledWith(
      'https://test.supabase.co',
      'test-anon-key',
      expect.objectContaining({
        cookies: expect.objectContaining({
          getAll: expect.any(Function),
          setAll: expect.any(Function),
        }),
      }),
    );
  });

  it('createSupabaseServer uses local-mode client when DATA_PROVIDER is local', async () => {
    process.env.DATA_PROVIDER = 'local';
    vi.resetModules();
    const { createSupabaseServer } = await import('./server');
    const client = await createSupabaseServer();
    expect(mockCreateServerClient).not.toHaveBeenCalled();
    expect(client.auth.getUser).toBeDefined();
  });

  it('createSupabaseAnonClient uses SQLite without Supabase URL when DATA_PROVIDER is local', async () => {
    process.env.DATA_PROVIDER = 'local';
    vi.resetModules();
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const { createSupabaseAnonClient } = await import('./anon-client');
    const client = createSupabaseAnonClient();
    expect(client.from).toBeDefined();
    expect(client.rpc).toBeDefined();
  });
});
