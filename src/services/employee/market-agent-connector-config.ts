/**
 * @file market-agent-connector-config.ts
 * @brief 解析市场代理 adapter 元数据（model_config JSONB）。无出站 URL；旧 BaseUrl 字段可保留但不再校验。
 */

export interface MarketAgentA2AConfig {
  adapterType: 'a2a';
  /** 可选元数据；Nexora 不向 agent 发起 HTTP */
  agentCardPath?: string;
  /** A2A base URL（兼容旧字段 apiEndpoint） */
  a2aBaseUrl?: string;
  /**
   * 可选：当 A2A agent 需要额外鉴权时使用。
   * 兼容旧配置：某些市场代理在 modelConfig 中会提供 apiKey/authHeader。
   */
  apiKey?: string;
  authHeader?: string;
}

export interface MarketAgentOpenClawConfig {
  adapterType: 'openclaw';
  openclawAgentId?: string;
}

export interface MarketAgentDeerFlowConfig {
  adapterType: 'deerflow';
  deerflowAssistantId?: string;
  deerflowLanggraphPath?: string;
}

export interface MarketAgentNanobotConfig {
  adapterType: 'nanobot';
  nanobotTenantId?: string;
}

export interface MarketAgentCoPawConfig {
  adapterType: 'copaw';
  copawTenantId?: string;
}

export type MarketAgentConnectorConfig =
  | MarketAgentA2AConfig
  | MarketAgentOpenClawConfig
  | MarketAgentDeerFlowConfig
  | MarketAgentNanobotConfig
  | MarketAgentCoPawConfig;

function parseMarketAgentA2AConfig(modelConfig: Record<string, unknown>): MarketAgentA2AConfig {
  const cfg = modelConfig ?? {};
  const agentCardPath =
    typeof cfg.agentCardPath === 'string' && cfg.agentCardPath.trim() !== ''
      ? cfg.agentCardPath.trim()
      : undefined;
  const a2aBaseUrl =
    typeof cfg.a2aBaseUrl === 'string' && cfg.a2aBaseUrl.trim() !== ''
      ? cfg.a2aBaseUrl.trim()
      : typeof cfg.apiEndpoint === 'string' && cfg.apiEndpoint.trim() !== ''
        ? cfg.apiEndpoint.trim()
        : undefined;
  const apiKey = typeof cfg.apiKey === 'string' && cfg.apiKey.trim() !== '' ? cfg.apiKey.trim() : undefined;
  const authHeader =
    typeof cfg.authHeader === 'string' && cfg.authHeader.trim() !== '' ? cfg.authHeader.trim() : undefined;
  return {
    adapterType: 'a2a',
    agentCardPath,
    a2aBaseUrl,
    apiKey,
    authHeader,
  };
}

function parseMarketAgentOpenClawConfig(modelConfig: Record<string, unknown>): MarketAgentOpenClawConfig {
  const cfg = modelConfig ?? {};
  return {
    adapterType: 'openclaw',
    openclawAgentId:
      typeof cfg.openclawAgentId === 'string' && cfg.openclawAgentId.trim() !== ''
        ? cfg.openclawAgentId.trim()
        : 'main',
  };
}

function parseMarketAgentDeerFlowConfig(modelConfig: Record<string, unknown>): MarketAgentDeerFlowConfig {
  const cfg = modelConfig ?? {};
  return {
    adapterType: 'deerflow',
    deerflowAssistantId:
      typeof cfg.deerflowAssistantId === 'string' && cfg.deerflowAssistantId.trim() !== ''
        ? cfg.deerflowAssistantId.trim()
        : 'lead_agent',
    deerflowLanggraphPath:
      typeof cfg.deerflowLanggraphPath === 'string' && cfg.deerflowLanggraphPath.trim() !== ''
        ? cfg.deerflowLanggraphPath.trim()
        : '/api/langgraph',
  };
}

function parseMarketAgentNanobotConfig(modelConfig: Record<string, unknown>): MarketAgentNanobotConfig {
  const cfg = modelConfig ?? {};
  return {
    adapterType: 'nanobot',
    nanobotTenantId:
      typeof cfg.nanobotTenantId === 'string' && cfg.nanobotTenantId.trim() !== ''
        ? cfg.nanobotTenantId.trim()
        : undefined,
  };
}

function parseMarketAgentCoPawConfig(modelConfig: Record<string, unknown>): MarketAgentCoPawConfig {
  const cfg = modelConfig ?? {};
  return {
    adapterType: 'copaw',
    copawTenantId:
      typeof cfg.copawTenantId === 'string' && cfg.copawTenantId.trim() !== ''
        ? cfg.copawTenantId.trim()
        : undefined,
  };
}

export function parseMarketAgentConnectorConfig(
  modelConfig: Record<string, unknown> | null | undefined,
): MarketAgentConnectorConfig {
  const cfg = modelConfig ?? {};
  const adapterType =
    typeof cfg.adapterType === 'string' && cfg.adapterType.trim() !== ''
      ? cfg.adapterType.trim().toLowerCase()
      : 'a2a';

  if (adapterType === 'openclaw') {
    return parseMarketAgentOpenClawConfig(cfg);
  }

  if (adapterType === 'deerflow') {
    return parseMarketAgentDeerFlowConfig(cfg);
  }

  if (adapterType === 'nanobot') {
    return parseMarketAgentNanobotConfig(cfg);
  }

  if (adapterType === 'copaw') {
    return parseMarketAgentCoPawConfig(cfg);
  }

  return parseMarketAgentA2AConfig(cfg);
}
