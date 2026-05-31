import { describe, expect, it } from 'vitest';
import { parseMarketAgentConnectorConfig } from '@/services/employee/market-agent-connector-config';

describe('market-agent connector config parser', () => {
  it('parses minimal A2A config', () => {
    const cfg = parseMarketAgentConnectorConfig({});
    expect(cfg.adapterType).toBe('a2a');
  });

  it('parses openclaw adapter and applies defaults', () => {
    const cfg = parseMarketAgentConnectorConfig({
      adapterType: 'openclaw',
    });

    expect(cfg.adapterType).toBe('openclaw');
    if (cfg.adapterType !== 'openclaw') {
      throw new Error('Expected openclaw config');
    }
    expect(cfg.openclawAgentId).toBe('main');
  });

  it('parses deerflow adapter and applies defaults', () => {
    const cfg = parseMarketAgentConnectorConfig({
      adapterType: 'deerflow',
    });

    expect(cfg.adapterType).toBe('deerflow');
    if (cfg.adapterType !== 'deerflow') {
      throw new Error('Expected deerflow config');
    }
    expect(cfg.deerflowAssistantId).toBe('lead_agent');
    expect(cfg.deerflowLanggraphPath).toBe('/api/langgraph');
  });
});
