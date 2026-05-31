// ============================================================
// AI Employee Types
// Requirements: 1.2, 5.3
// ============================================================

export type EmployeeStatus = 'active' | 'inactive' | 'free';

export interface PlatformBuiltConfig {
  modelProvider: 'gpt' | 'claude' | 'gemini' | 'deepseek' | 'minimax';
  systemPrompt?: string;
  /** 创建时填写的角色自定义要求（规划向平台自建员工） */
  roleCustomRequirements?: string;
}

/** 外部市场代理连接配置（model_config）；apiEndpoint 为旧字段，解析时等同 a2aBaseUrl */
export interface MarketAgentA2AModelConfig {
  a2aBaseUrl?: string;
  /** @deprecated 使用 a2aBaseUrl */
  apiEndpoint?: string;
  agentCardPath?: string;
  apiKey?: string;
  authHeader?: string;
}

export interface AIEmployee {
  id: string;
  uniqueIdentifier: string;
  organizationId: string | null;
  capabilityTags: string[];
  /** Free-text expertise; not used for dispatch capability matching. */
  capabilityDescriptors: string[];
  sourceType: 'market-agent' | 'platform-built';
  modelConfig?: PlatformBuiltConfig | MarketAgentA2AModelConfig;
  status: EmployeeStatus;
  createdAt: Date;
}

export interface RegisterEmployeeInput {
  uniqueIdentifier: string;
  capabilityTags: string[];
  sourceType: 'market-agent' | 'platform-built';
  modelConfig?: PlatformBuiltConfig | MarketAgentA2AModelConfig;
}

/** Register an employee bound to an organization (active by default). */
export interface CreateOrganizationEmployeeInput
  extends Omit<RegisterEmployeeInput, 'modelConfig'> {
  organizationId: string;
  status?: EmployeeStatus;
  /** 规划向平台自建：必填（由服务端校验）；用于生成 systemPrompt */
  roleCustomRequirements?: string;
  /** Optional display / LLM context lines (not used for task dispatch). */
  capabilityDescriptors?: string[];
  /** Platform-built, market-agent endpoint config, or partial — stored as JSONB */
  modelConfig?: PlatformBuiltConfig | Record<string, unknown>;
}
