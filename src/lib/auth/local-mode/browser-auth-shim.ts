'use client';

import type { AuthError, Session, User } from '@supabase/supabase-js';

type AuthResponse = {
  data: { user: User | null; session: Session | null };
  error: AuthError | null;
};

function authError(message: string): AuthError {
  return { message, name: 'AuthApiError', status: 400 } as AuthError;
}

async function parseAuthJson(response: Response): Promise<{ user?: User; error?: string }> {
  return (await response.json().catch(() => ({}))) as { user?: User; error?: string };
}

let cachedUser: User | null = null;
let sessionLoadPromise: Promise<User | null> | null = null;

async function loadSessionUser(): Promise<User | null> {
  if (sessionLoadPromise) {
    return sessionLoadPromise;
  }
  sessionLoadPromise = (async () => {
    try {
      const res = await fetch('/api/auth/local/session', { credentials: 'same-origin' });
      const json = await parseAuthJson(res);
      cachedUser = res.ok && json.user ? json.user : null;
      return cachedUser;
    } catch {
      cachedUser = null;
      return null;
    } finally {
      sessionLoadPromise = null;
    }
  })();
  return sessionLoadPromise;
}

export function createLocalBrowserAuthShim() {
  return {
    async getUser(): Promise<AuthResponse> {
      const user = cachedUser ?? (await loadSessionUser());
      return { data: { user, session: user ? ({} as Session) : null }, error: null };
    },

    async getSession(): Promise<{ data: { session: Session | null }; error: AuthError | null }> {
      const user = cachedUser ?? (await loadSessionUser());
      return {
        data: { session: user ? ({ user } as Session) : null },
        error: null,
      };
    },

    async signInWithPassword(input: {
      email: string;
      password: string;
    }): Promise<AuthResponse> {
      const res = await fetch('/api/auth/local/login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const json = await parseAuthJson(res);
      if (!res.ok || !json.user) {
        return {
          data: { user: null, session: null },
          error: authError(json.error ?? 'Login failed'),
        };
      }
      cachedUser = json.user;
      return { data: { user: json.user, session: {} as Session }, error: null };
    },

    async signUp(input: { email: string; password: string }): Promise<AuthResponse> {
      const res = await fetch('/api/auth/local/register', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const json = await parseAuthJson(res);
      if (!res.ok || !json.user) {
        return {
          data: { user: null, session: null },
          error: authError(json.error ?? 'Registration failed'),
        };
      }
      cachedUser = json.user;
      return { data: { user: json.user, session: {} as Session }, error: null };
    },

    async signOut(): Promise<{ error: AuthError | null }> {
      await fetch('/api/auth/local/logout', { method: 'POST', credentials: 'same-origin' });
      cachedUser = null;
      return { error: null };
    },

    async signInWithOAuth(): Promise<AuthResponse> {
      return {
        data: { user: null, session: null },
        error: authError('OAuth is not available in local deployment mode. Use email and password.'),
      };
    },

    onAuthStateChange(
      _callback: (event: string, session: Session | null) => void,
    ): { data: { subscription: { unsubscribe: () => void } } } {
      return { data: { subscription: { unsubscribe: () => {} } } };
    },
  };
}
