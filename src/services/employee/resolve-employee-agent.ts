/**
 * @file resolve-employee-agent.ts
 * @brief 按 ai_employees.source_type 解析 EmployeeAgent（市场代理连接器或平台内 AgentRuntime）
 */

import { getWorkflowDbClientOrServer } from '@/lib/supabase/workflow-db-context';
import type { AIAdapter } from '@/services/ai/ai-adapter';
import { parseMarketAgentConnectorConfig } from '@/services/employee/market-agent-connector-config';
import { createMarketAgentConnector } from '@/services/employee/market-agent-connector';
import { createPlatformAgentRuntime } from '@/services/employee/platform-agent-runtime';
import type { EmployeeAgent } from '@/types/employee-agent';

export async function resolveEmployeeAgent(
  employeeId: string,
  adapterOverride?: AIAdapter,
): Promise<EmployeeAgent> {
  if (!employeeId || employeeId.trim() === '') {
    throw new Error('employeeId is required');
  }

  const supabase = await getWorkflowDbClientOrServer();
  const { data, error } = await supabase
    .from('ai_employees')
    .select('source_type, model_config')
    .eq('id', employeeId)
    .single();

  if (error || !data) {
    throw new Error(
      `Failed to load employee for agent resolution: ${error?.message ?? 'not found'}`,
    );
  }

  const sourceType = (data as Record<string, unknown>).source_type as string;
  const modelConfig = (data as Record<string, unknown>).model_config as
    | Record<string, unknown>
    | null;

  if (sourceType === 'market-agent') {
    const connectorCfg = parseMarketAgentConnectorConfig(modelConfig);
    return createMarketAgentConnector(employeeId, connectorCfg);
  }

  return createPlatformAgentRuntime(employeeId, adapterOverride);
}
