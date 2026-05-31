import 'server-only';

import { createOrganizationUseCase } from '@/application/organization/create-organization';
import { listFounderOrganizationsUseCase } from '@/application/organization/list-founder-organizations';
import { establishLocalAuthSession } from '@/lib/auth/local-mode/auth-service';
import {
  LOCAL_GUEST_DEFAULT_ORG_NAME,
  localGuestOrgName,
} from '@/lib/auth/local-mode/guest-access-config';
import {
  findOrCreateLocalGuestUser,
  LOCAL_GUEST_USER_EMAIL,
} from '@/lib/auth/local-mode/users-repository';
import { createLocalModePersistenceClient } from '@/lib/supabase/local-mode-persistence-client';

export { LOCAL_GUEST_DEFAULT_ORG_NAME, localGuestOrgName } from '@/lib/auth/local-mode/guest-access-config';
export {
  isLocalGuestAccessEnabled,
  safeGuestRedirectPath,
  hasLocalAuthSessionCookie,
} from '@/lib/auth/local-mode/guest-access-config';

/**
 * Idempotent bootstrap: guest user + session cookie + seed organization when none exist.
 *
 * **Seed organization** = automatically insert one default org (e.g. "Local Workspace") so
 * Dashboard metrics and org-scoped pages are not empty on first visit.
 */
export async function bootstrapLocalGuestSession(): Promise<{ userId: string; organizationId: string | null }> {
  const record = findOrCreateLocalGuestUser(LOCAL_GUEST_USER_EMAIL);
  const user = await establishLocalAuthSession(record.id);

  const supabase = createLocalModePersistenceClient();
  const organizations = await listFounderOrganizationsUseCase({
    supabase,
    founderId: user.id,
  });

  if (organizations.length > 0) {
    return { userId: user.id, organizationId: organizations[0]!.id };
  }

  const org = await createOrganizationUseCase({
    supabase,
    founderId: user.id,
    name: localGuestOrgName(),
    startupCredits: 0,
  });

  return { userId: user.id, organizationId: org.id };
}
