/**
 * @file market-agent-api-key-crypto.ts
 * @brief Generate and verify Nexora market agent API keys (hashed at rest).
 */

import { createHash, randomBytes } from 'node:crypto';

const PREFIX = 'nx_';

function getPepper(): string {
  return process.env.MARKET_AGENT_API_KEY_PEPPER?.trim() || 'nexora_dev_pepper_change_me';
}

export type GeneratedMarketAgentApiKey = {
  /** Full secret shown once to the user (e.g. nx_...). */
  fullKey: string;
  keyPrefix: string;
  keyHash: string;
};

export function generateMarketAgentApiKey(): GeneratedMarketAgentApiKey {
  const secret = randomBytes(24).toString('base64url');
  const fullKey = `${PREFIX}${secret}`;
  const keyHash = createHash('sha256').update(`${getPepper()}:${fullKey}`, 'utf8').digest('hex');
  const keyPrefix = fullKey.length >= 12 ? fullKey.slice(0, 12) : fullKey;
  return { fullKey, keyPrefix, keyHash };
}

export function hashMarketAgentApiKey(fullKey: string): string {
  return createHash('sha256').update(`${getPepper()}:${fullKey.trim()}`, 'utf8').digest('hex');
}
