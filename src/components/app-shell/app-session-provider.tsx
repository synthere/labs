'use client';

import { createContext, useContext, useMemo, type ReactNode } from 'react';

import type { AppShellPrimaryOrganization, AppShellUser } from '@/lib/app-shell/load-app-shell-session';

type AppSessionContextValue = {
  user: AppShellUser | null;
  primaryOrganization: AppShellPrimaryOrganization | null;
  isAuthenticated: boolean;
  /** Convenience shorthand — avoids `user?.id ?? null` at every call site */
  userId: string | null;
  /** Convenience shorthand — avoids `primaryOrganization?.id ?? null` at every call site */
  organizationId: string | null;
  /** True when a primary organization is present */
  hasPrimaryOrganization: boolean;
};

const AppSessionContext = createContext<AppSessionContextValue | null>(null);

export function AppSessionProvider({
  children,
  user,
  primaryOrganization,
}: {
  children: ReactNode;
  user: AppShellUser | null;
  primaryOrganization: AppShellPrimaryOrganization | null;
}) {
  const value = useMemo<AppSessionContextValue>(
    () => ({
      user,
      primaryOrganization,
      isAuthenticated: null !== user,
      userId: user?.id ?? null,
      organizationId: primaryOrganization?.id ?? null,
      hasPrimaryOrganization: null !== primaryOrganization,
    }),
    [primaryOrganization, user],
  );

  return <AppSessionContext.Provider value={value}>{children}</AppSessionContext.Provider>;
}

export function useAppSession(): AppSessionContextValue {
  const ctx = useContext(AppSessionContext);
  if (null === ctx) {
    throw new Error('useAppSession must be used within AppSessionProvider');
  }
  return ctx;
}
