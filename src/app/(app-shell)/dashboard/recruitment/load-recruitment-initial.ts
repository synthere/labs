import 'server-only';

import { loadFounderContext } from '@/lib/app-shell/load-founder-context';
import {
  loadRecruitmentDashboard,
  type RecruitmentDashboardPayload,
} from '@/services/recruitment/load-recruitment-dashboard';

export type RecruitmentInitialPayload = RecruitmentDashboardPayload | null;

export async function loadRecruitmentInitial(): Promise<RecruitmentInitialPayload> {
  const { supabase, userId, organizations } = await loadFounderContext({
    includeOrganizations: true,
  });
  if (!userId) {
    return null;
  }

  return loadRecruitmentDashboard({ supabase, organizations });
}
