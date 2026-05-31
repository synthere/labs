/**
 * @file market-agent-connector.ts
 * @brief 市场代理连接器：出站 HTTP 已关闭，执行经 market_agent_runs 由 agent 拉取（方案 B）。
 */

import type { MarketAgentConnectorConfig } from '@/services/employee/market-agent-connector-config';
import type { EmployeeAgent, EmployeeAgentRunInput, EmployeeAgentRunResult } from '@/types/employee-agent';

export class MarketAgentOutboundDisabledError extends Error {
  constructor() {
    super(
      'Outbound HTTP to market agents is disabled. Use GET /api/market/agent-runs and POST .../complete with a market API key.',
    );
    this.name = 'MarketAgentOutboundDisabledError';
  }
}

/**
 * 同步 `EmployeeAgent.run` 不再向任何 BaseUrl 发起请求；非 planner 且仍为 market-agent 的步骤会收到此错误，直至对应 step 接入异步 runs。
 */
export function createMarketAgentConnector(employeeId: string, _config: MarketAgentConnectorConfig): EmployeeAgent {
  void _config;
  return {
    async run(input: EmployeeAgentRunInput): Promise<EmployeeAgentRunResult> {
      if (input.employeeId !== employeeId) {
        throw new Error('employeeId mismatch in market agent connector');
      }
      throw new MarketAgentOutboundDisabledError();
    },
  };
}
