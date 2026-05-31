'use client';

import Link from 'next/link';
import { useState } from 'react';
import { CheckCircle2, UserPlus } from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { Alert, Button, Card, Input, Label } from '@/components/ui';
import { isPublicLocalAuthMode } from '@/lib/data-provider';
import { useLanguage } from '@/lib/i18n/language-context';

const isLocalAuth = isPublicLocalAuthMode();

export default function RegisterPage() {
  const { t } = useLanguage();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<string | null>(null);

  async function handleOAuthLogin(provider: 'google' | 'github') {
    setError(null);
    setOauthLoading(provider);
    const { error: authError } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
      },
    });
    if (authError) {
      setError(authError.message);
      setOauthLoading(null);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!email.trim() || !password.trim()) {
      setError(t('auth.emailPasswordRequired'));
      return;
    }

    if (password !== confirmPassword) {
      setError(t('auth.passwordMismatch'));
      return;
    }

    if (password.length < 6) {
      setError(t('auth.passwordTooShort'));
      return;
    }

    setLoading(true);
    const { error: authError } = await supabase.auth.signUp({
      email,
      password,
    });
    setLoading(false);

    if (authError) {
      setError(authError.message);
      return;
    }

    if (isLocalAuth) {
      window.location.href = '/dashboard/organization';
      return;
    }

    setSuccess(true);
  }

  if (success) {
    return (
      <main className="relative flex min-h-screen items-center justify-center bg-nb-bg p-4">
        <Card className="w-full max-w-md text-center shadow-[var(--shadow-elevated)]" padding="lg">
          <h1 className="nb-page-title mb-4 inline-flex items-center justify-center gap-2">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-nb-text-muted" aria-hidden="true" />
            <span>{t('auth.registerSuccessTitle')}</span>
          </h1>
          <p className="text-nb-text-muted">{t('auth.registerSuccessBody')}</p>
          <Link
            href="/auth/login"
            className="mt-6 inline-block font-medium text-nb-accent hover:underline"
          >
            {t('auth.goToLogin')}
          </Link>
        </Card>
      </main>
    );
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center bg-nb-bg p-4">
      <Card className="w-full max-w-md shadow-[var(--shadow-elevated)]" padding="lg">

        <h1 className="nb-page-title mb-2 flex items-center justify-center gap-2">
          <UserPlus className="h-5 w-5 shrink-0 text-nb-text-muted" aria-hidden="true" />
          <span>{t('auth.registerTitle')}</span>
        </h1>
        <p className="mb-6 text-center text-sm text-nb-text-muted">
          {t('brand.name')}
        </p>

        {isLocalAuth ? (
          <Alert variant="info" className="mb-4 text-left text-sm">
            {t('auth.localModeHint')}
          </Alert>
        ) : null}

        {!isLocalAuth ? (
        <div className="space-y-3">
          <Button
            type="button"
            variant="outline"
            size="md"
            fullWidth
            disabled={oauthLoading !== null}
            onClick={() => handleOAuthLogin('google')}
            className="gap-3"
          >
            <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/>
              <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
              <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
              <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
            </svg>
            {oauthLoading === 'google' ? t('auth.oauthRedirecting') : t('auth.oauthGoogleRegister')}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="md"
            fullWidth
            disabled={oauthLoading !== null}
            onClick={() => handleOAuthLogin('github')}
            className="gap-3 border border-[#24292f] bg-[#24292f] text-white hover:bg-[#1b1f23] hover:text-white"
          >
            <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path fillRule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2z" clipRule="evenodd"/>
            </svg>
            {oauthLoading === 'github' ? t('auth.oauthRedirecting') : t('auth.oauthGithubRegister')}
          </Button>
        </div>
        ) : null}

        {!isLocalAuth ? (
        <div className="relative my-6">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t" />
          </div>
          <div className="relative flex justify-center text-sm">
            <span className="bg-nb-surface px-2 text-nb-text-muted">{t('auth.dividerOrEmail')}</span>
          </div>
        </div>
        ) : null}

        <form onSubmit={handleRegister} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email">{t('auth.email')}</Label>
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              required
              error={!!error}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">{t('auth.password')}</Label>
            <Input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t('auth.passwordPlaceholderMin')}
              required
              error={!!error}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="confirmPassword">{t('auth.confirmPassword')}</Label>
            <Input
              id="confirmPassword"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder={t('auth.passwordAgain')}
              required
              error={!!error}
            />
          </div>
          {error && <Alert variant="error" role="alert">{error}</Alert>}
          <Button
            type="submit"
            variant="primary"
            size="md"
            fullWidth
            loading={loading}
          >
            {loading ? t('common.registering') : t('auth.registerTitle')}
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-nb-text-muted">
          {t('auth.hasAccount')}{' '}
          <Link href="/auth/login" className="font-medium text-nb-accent hover:underline">
            {t('auth.loginLink')}
          </Link>
        </p>
      </Card>
    </main>
  );
}
