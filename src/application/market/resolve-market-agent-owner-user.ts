/**
 * @file resolve-market-agent-owner-user.ts
 * @brief Map ai_employee (market-agent) to registered_by_user_id via staffing contract.
 */

import { getWorkflowDbClientOrServer } from '@/lib/supabase/workflow-db-context';

/**
 * Returns the market profile owner's auth user id for a recruited market-agent employee, if any.
 */
export async function resolveMarketAgentOwnerUserIdForEmployee(
  employeeId: string,
): Promise<string | null> {
  const id = employeeId.trim();
  if (!id) {
    return null;
  }

  const supabase = await getWorkflowDbClientOrServer();
  const { data: contractRow, error: cErr } = await supabase
    .from('staffing_contracts')
    .select('market_agent_profile_id')
    .eq('ai_employee_id', id)
    .eq('contract_status', 'active')
    .limit(1)
    .maybeSingle();

  if (cErr || !contractRow) {
    return null;
  }

  const profileId = (contractRow as { market_agent_profile_id?: string }).market_agent_profile_id;
  if (!profileId) {
    return null;
  }

  const { data: profileRow, error: pErr } = await supabase
    .from('market_agent_profiles')
    .select('registered_by_user_id')
    .eq('id', profileId)
    .maybeSingle();

  if (pErr || !profileRow) {
    return null;
  }

  const uid = (profileRow as { registered_by_user_id?: string | null }).registered_by_user_id;
  return typeof uid === 'string' && uid.trim() !== '' ? uid.trim() : null;
}
