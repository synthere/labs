// ============================================================
// DirectiveService — Unit Tests
// Requirements: 7.1, 7.2, 7.3, 7.4, 7.5
// ============================================================

import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockFrom = vi.hoisted(() => vi.fn());

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServer: vi.fn().mockResolvedValue({ from: mockFrom }),
}));

import {
  publishDirective,
  getDirectives,
  escalateDispute,
  getDisputeEscalations,
  getWeeklyReport,
  shouldAllEmployeesReceive,
  computeTaskCompletionRate,
} from './directive-service';

// ---- Chain builder (same pattern as finance.test.ts) ----

function buildChain(result: { data?: unknown; error?: unknown }): Record<string, unknown> {
  const chain: Record<string, unknown> = {};
  const self = () => chain;
  chain.select = vi.fn().mockImplementation(self);
  chain.insert = vi.fn().mockImplementation(self);
  chain.update = vi.fn().mockImplementation(self);
  chain.eq = vi.fn().mockImplementation(self);
  chain.gte = vi.fn().mockImplementation(self);
  chain.order = vi.fn().mockImplementation(self);
  chain.single = vi.fn().mockReturnValue(Promise.resolve(result));
  chain.then = (res: (v: unknown) => void, rej?: (e: unknown) => void) =>
    Promise.resolve(result).then(res, rej);
  return chain;
}

function singleChain(data: unknown, error: unknown = null) {
  return buildChain({ data, error });
}

function listChain(data: unknown[], error: unknown = null) {
  const chain = buildChain({ data, error });
  // For list queries, the chain resolves without .single()
  chain.then = (res: (v: unknown) => void, rej?: (e: unknown) => void) =>
    Promise.resolve({ data, error }).then(res, rej);
  return chain;
}

describe('DirectiveService', () => {
  beforeEach(() => vi.clearAllMocks());

  // ---- Pure functions ----

  describe('shouldAllEmployeesReceive', () => {
    it('should return true for any org-level directive', () => {
      expect(shouldAllEmployeesReceive({ content: '新的内容方向' })).toBe(true);
    });

    it('should return true for empty content', () => {
      expect(shouldAllEmployeesReceive({ content: '' })).toBe(true);
    });
  });

  describe('computeTaskCompletionRate', () => {
    it('should return 0 when total is 0', () => {
      expect(computeTaskCompletionRate(0, 0)).toBe(0);
    });

    it('should return correct rate', () => {
      expect(computeTaskCompletionRate(3, 10)).toBeCloseTo(0.3);
    });

    it('should cap at 1', () => {
      expect(computeTaskCompletionRate(15, 10)).toBe(1);
    });

    it('should return 0 when total is negative', () => {
      expect(computeTaskCompletionRate(5, -1)).toBe(0);
    });
  });

  // ---- publishDirective ----

  describe('publishDirective', () => {
    it('should reject when orgId is empty', async () => {
      await expect(publishDirective('', 'test')).rejects.toThrow('organizationId is required');
    });

    it('should reject when content is empty', async () => {
      await expect(publishDirective('org-1', '')).rejects.toThrow('content is required');
    });

    it('should insert directive and return mapped result', async () => {
      const dbRow = {
        id: 'dir-1',
        organization_id: 'org-1',
        content: '聚焦 AI 技术内容',
        created_at: '2024-06-01T00:00:00Z',
      };
      mockFrom.mockReturnValueOnce(singleChain(dbRow));

      const result = await publishDirective('org-1', '聚焦 AI 技术内容');
      expect(result).toEqual({
        id: 'dir-1',
        organizationId: 'org-1',
        content: '聚焦 AI 技术内容',
        createdAt: new Date('2024-06-01T00:00:00Z'),
      });
      expect(mockFrom).toHaveBeenCalledWith('directives');
    });

    it('should throw on Supabase error', async () => {
      mockFrom.mockReturnValueOnce(singleChain(null, { message: 'db error' }));
      await expect(publishDirective('org-1', 'test')).rejects.toThrow('Failed to publish directive: db error');
    });
  });

  // ---- getDirectives ----

  describe('getDirectives', () => {
    it('should return mapped directives', async () => {
      const rows = [
        { id: 'dir-1', organization_id: 'org-1', content: 'Directive 1', created_at: '2024-06-01T00:00:00Z' },
        { id: 'dir-2', organization_id: 'org-1', content: 'Directive 2', created_at: '2024-06-02T00:00:00Z' },
      ];
      mockFrom.mockReturnValueOnce(listChain(rows));

      const result = await getDirectives('org-1');
      expect(result).toHaveLength(2);
      expect(result[0].id).toBe('dir-1');
      expect(result[1].content).toBe('Directive 2');
    });

    it('should throw on Supabase error', async () => {
      mockFrom.mockReturnValueOnce(listChain([], { message: 'query failed' }));
      await expect(getDirectives('org-1')).rejects.toThrow('Failed to get directives');
    });
  });

  // ---- escalateDispute ----

  describe('escalateDispute', () => {
    it('should reject when orgId is empty', async () => {
      await expect(escalateDispute('', 'dispute', ['e1', 'e2'])).rejects.toThrow('organizationId is required');
    });

    it('should reject when description is empty', async () => {
      await expect(escalateDispute('org-1', '', ['e1', 'e2'])).rejects.toThrow('disputeDescription is required');
    });

    it('should reject when fewer than 2 employees involved', async () => {
      await expect(escalateDispute('org-1', 'dispute', ['e1'])).rejects.toThrow('at least 2 involved employees');
    });

    it('should insert dispute and return mapped result', async () => {
      const dbRow = {
        id: 'disp-1',
        organization_id: 'org-1',
        description: '任务分配争议',
        involved_employees: ['e1', 'e2'],
        status: 'pending',
        created_at: '2024-06-01T00:00:00Z',
      };
      mockFrom.mockReturnValueOnce(singleChain(dbRow));

      const result = await escalateDispute('org-1', '任务分配争议', ['e1', 'e2']);
      expect(result).toEqual({
        id: 'disp-1',
        organizationId: 'org-1',
        description: '任务分配争议',
        involvedEmployees: ['e1', 'e2'],
        status: 'pending',
        createdAt: new Date('2024-06-01T00:00:00Z'),
      });
      expect(mockFrom).toHaveBeenCalledWith('dispute_escalations');
    });

    it('should throw on Supabase error', async () => {
      mockFrom.mockReturnValueOnce(singleChain(null, { message: 'insert failed' }));
      await expect(escalateDispute('org-1', 'dispute', ['e1', 'e2'])).rejects.toThrow('Failed to escalate dispute');
    });
  });

  // ---- getDisputeEscalations ----

  describe('getDisputeEscalations', () => {
    it('should return mapped disputes', async () => {
      const rows = [
        {
          id: 'disp-1', organization_id: 'org-1', description: 'Dispute 1',
          involved_employees: ['e1', 'e2'], status: 'pending', created_at: '2024-06-01T00:00:00Z',
        },
      ];
      mockFrom.mockReturnValueOnce(listChain(rows));

      const result = await getDisputeEscalations('org-1');
      expect(result).toHaveLength(1);
      expect(result[0].status).toBe('pending');
    });

    it('should throw on Supabase error', async () => {
      mockFrom.mockReturnValueOnce(listChain([], { message: 'query failed' }));
      await expect(getDisputeEscalations('org-1')).rejects.toThrow('Failed to get dispute escalations');
    });
  });

  // ---- getWeeklyReport ----

  describe('getWeeklyReport', () => {
    it('should aggregate weekly report data', async () => {
      // Workflows
      mockFrom.mockReturnValueOnce(
        listChain([
          { id: 'wf-1', current_state: 'completed' },
          { id: 'wf-2', current_state: 'completed' },
          { id: 'wf-3', current_state: 'writing' },
        ]),
      );
      // Revenue
      mockFrom.mockReturnValueOnce(listChain([{ amount: '500.00' }, { amount: '300.00' }]));
      // Disputes
      mockFrom.mockReturnValueOnce(listChain([{ id: 'disp-1' }]));

      const report = await getWeeklyReport('org-1');
      expect(report.contentOutputCount).toBe(2);
      expect(report.taskCompletionRate).toBeCloseTo(2 / 3);
      expect(report.revenueSummary).toBe(800);
      expect(report.aiInterventionRequests).toBe(1);
    });

    it('should return zeros when no data', async () => {
      mockFrom.mockReturnValueOnce(listChain([]));
      mockFrom.mockReturnValueOnce(listChain([]));
      mockFrom.mockReturnValueOnce(listChain([]));

      const report = await getWeeklyReport('org-1');
      expect(report.contentOutputCount).toBe(0);
      expect(report.taskCompletionRate).toBe(0);
      expect(report.revenueSummary).toBe(0);
      expect(report.aiInterventionRequests).toBe(0);
    });

    it('should throw when workflow query fails', async () => {
      mockFrom.mockReturnValueOnce(listChain([], { message: 'wf error' }));
      await expect(getWeeklyReport('org-1')).rejects.toThrow('Failed to fetch workflows');
    });
  });
});
