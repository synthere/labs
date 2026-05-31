import 'server-only';

import { cache } from 'react';
import type { FounderOrganizationRow } from '@/application/organization/founder-organization-row';
import { listFounderOrganizationsUseCase } from '@/application/organization/list-founder-organizations';
import { ensureUserSignupCredits } from '@/services/finance/finance';
import type {
  AppShellPrimaryOrganization,
  AppShellUser,
} from '@/lib/app-shell/app-shell-session-shared';
import {
  readAvatarInitial,
  readAvatarUrl,
} from '@/lib/app-shell/app-shell-session-shared';
import { createSupabaseServer } from '@/lib/supabase/server';

export type FounderContext = {
  supabase: Awaited<ReturnType<typeof createSupabaseServer>>;
  userId: string | null;
  user: AppShellUser | null;
  organizations: FounderOrganizationRow[];
  primaryOrganization: AppShellPrimaryOrganization | null;
};

export type LoadFounderContextOptions = {
  includeOrganizations?: boolean;
};

const loadFounderContextCached = cache(
  async (includeOrganizations: boolean): Promise<FounderContext> => {
    const supabase = await createSupabaseServer();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return {
        supabase,
        userId: null,
        user: null,
        organizations: [],
        primaryOrganization: null,
      };
    }

    try {
      await ensureUserSignupCredits({
        userId: user.id,
        userCreatedAt: user.created_at,
      });
    } catch (error) {
      console.error('ensureUserSignupCredits failed:', error);
    }

    const organizations = includeOrganizations
      ? await listFounderOrganizationsUseCase({
          supabase,
          founderId: user.id,
        })
      : [];

    const primaryOrganization = organizations[0]
      ? {
          id: organizations[0].id,
          name: organizations[0].name,
        }
      : null;

    return {
      supabase,
      userId: user.id,
      user: {
        id: user.id,
        email: user.email ?? null,
        avatarUrl: readAvatarUrl(user.user_metadata ?? null),
        avatarInitial: readAvatarInitial(user.email ?? null, user.id),
      },
      organizations,
      primaryOrganization,
    };
  },
);

export async function loadFounderContext(
  options: LoadFounderContextOptions = {},
): Promise<FounderContext> {
  return loadFounderContextCached(Boolean(options.includeOrganizations));
}
