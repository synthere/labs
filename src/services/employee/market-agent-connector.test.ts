import { describe, expect, it } from 'vitest';
import {
  createMarketAgentConnector,
  MarketAgentOutboundDisabledError,
} from '@/services/employee/market-agent-connector';
import type { EmployeeAgentRunInput } from '@/types/employee-agent';
import { CONTENT_PHASE_DETAIL } from '@/types/workflow-phase';

const baseInput: EmployeeAgentRunInput = {
  executionTaskId: 'task_1',
  organizationId: 'org_1',
  employeeId: 'emp_1',
  stepKind: 'build',
  phaseDetail: CONTENT_PHASE_DETAIL.buildArticle,
  mergedPrompt: 'system prompt',
  userMessage: 'hello',
};

describe('market-agent connector', () => {
  it('throws MarketAgentOutboundDisabledError (no outbound HTTP)', async () => {
    const connector = createMarketAgentConnector('emp_1', {
      adapterType: 'openclaw',
      openclawAgentId: 'main',
    });

    await expect(connector.run(baseInput)).rejects.toThrow(MarketAgentOutboundDisabledError);
  });
});
