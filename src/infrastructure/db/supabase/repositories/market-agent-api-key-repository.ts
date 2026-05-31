import type { SupabaseClient } from '@supabase/supabase-js';
import { generateMarketAgentApiKey, hashMarketAgentApiKey } from '@/lib/market-agent-api-key-crypto';
import { getWorkflowDbClientOrServer } from '@/lib/supabase/workflow-db-context';

export type MarketAgentApiKeyRow = {
  id: string;
  registeredByUserId: string;
  marketAgentProfileId?: string | null;
  name: string;
  keyPrefix: string;
  keyHash: string;
  createdAt: string;
  revokedAt?: string | null;
  lastUsedAt?: string | null;
};

function mapRow(row: Record<string, unknown>): MarketAgentApiKeyRow {
  return {
    id: row.id as string,
    registeredByUserId: row.registered_by_user_id as string,
    marketAgentProfileId: (row.market_agent_profile_id as string | null) ?? null,
    name: (row.name as string) ?? '',
    keyPrefix: row.key_prefix as string,
    keyHash: row.key_hash as string,
    createdAt: row.created_at as string,
    revokedAt: (row.revoked_at as string | null) ?? undefined,
    lastUsedAt: (row.last_used_at as string | null) ?? undefined,
  };
}

type ClientFactory = () => Promise<SupabaseClient> | SupabaseClient;

/**
 * Session-scoped API key CRUD (browser login). Key resolution for Bearer agents uses RPC + anon client elsewhere.
 */
export class MarketAgentApiKeyRepository {
  constructor(
    private readonly clientFactory: ClientFactory = async () => getWorkflowDbClientOrServer(),
  ) {}

  private async getClient(): Promise<SupabaseClient> {
    const c = this.clientFactory();
    return c instanceof Promise ? c : Promise.resolve(c);
  }

  async createForUser(input: { userId: string; name: string; marketAgentProfileId?: string | null }): Promise<{ row: MarketAgentApiKeyRow; fullKey: string }> {
    const supabase = await this.getClient();
    const { fullKey, keyPrefix, keyHash } = generateMarketAgentApiKey();
    const { data, error } = await supabase
      .from('market_agent_api_keys')
      .insert({
        registered_by_user_id: input.userId,
        market_agent_profile_id: input.marketAgentProfileId ?? null,
        name: input.name.trim() || 'default',
        key_prefix: keyPrefix,
        key_hash: keyHash,
      })
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(`Failed to create API key: ${error?.message ?? 'unknown'}`);
    }
    return { row: mapRow(data as Record<string, unknown>), fullKey };
  }

  async listForUser(userId: string): Promise<MarketAgentApiKeyRow[]> {
    const supabase = await this.getClient();
    const { data, error } = await supabase
      .from('market_agent_api_keys')
      .select('*')
      .eq('registered_by_user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error(`Failed to list API keys: ${error.message}`);
    }
    return ((data ?? []) as Record<string, unknown>[]).map(mapRow);
  }

  async revokeById(userId: string, keyId: string): Promise<void> {
    const supabase = await this.getClient();
    const now = new Date().toISOString();
    const { error } = await supabase
      .from('market_agent_api_keys')
      .update({ revoked_at: now })
      .eq('id', keyId)
      .eq('registered_by_user_id', userId)
      .is('revoked_at', null);

    if (error) {
      throw new Error(`Failed to revoke API key: ${error.message}`);
    }
  }

  /** @deprecated Use RPC `resolve_market_agent_api_key` via anon client in auth layer */
  async resolveUserIdByFullKey(fullKey: string): Promise<string | null> {
    const keyHash = hashMarketAgentApiKey(fullKey);
    const supabase = await this.getClient();
    const { data, error } = await supabase
      .from('market_agent_api_keys')
      .select('registered_by_user_id, revoked_at')
      .eq('key_hash', keyHash)
      .maybeSingle();

    if (error || !data) {
      return null;
    }
    if ((data as { revoked_at?: string | null }).revoked_at) {
      return null;
    }
    return (data as { registered_by_user_id: string }).registered_by_user_id;
  }
}
