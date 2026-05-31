import 'server-only';

import { loadFounderContext } from '@/lib/app-shell/load-founder-context';

export type {
  AppShellPrimaryOrganization,
  AppShellSession,
  AppShellUser,
} from '@/lib/app-shell/app-shell-session-shared';

export async function LoadAppShellSession() {
  const { user, primaryOrganization } = await loadFounderContext({
    includeOrganizations: false,
  });

  return {
    user,
    primaryOrganization,
  };
}

