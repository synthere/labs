// ============================================================
// MetricsTrackingService — Unit Tests
// Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.6
// ============================================================

import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockFrom = vi.hoisted(() => vi.fn());
const mockChannel = vi.hoisted(() => vi.fn());
const mockRemoveChannel = vi.hoisted(() => vi.fn());

vi.mock('@/lib/supabase/workflow-db-context', () => ({
  getWorkflowDbClientOrServer: vi.fn().mockResolvedValue({
    from: mockFrom,
    channel: mockChannel,
    removeChannel: mockRemoveChannel,
  }),
}));

import {
  computeStability,
  computeFluency,
  computeCoverage,
  computeInterventionRate,
  computeRatio,
  computeActivityScore,
  generateAlerts,
  isWithinEmployeeRange,
  computeMilestoneAlerts,
  getContentOutputStability,
  getCollaborationFluency,
  getRevenueCoverage,
  getHumanInterventionFrequency,
  getOrganizationTaskQualityMetrics,
  checkThresholds,
  getDashboardData,
  getActiveOrganizationCount,
  getEmployeesPerOrganization,
  getMonthlyCompletedWorkflows,
  getTotalWorkflowOutputs,
  getBreakEvenOrganizationCount,
  getMemoryBankUsage,
  getMilestoneData,
  subscribeToDashboardUpdates,
} from './metrics-tracking';
import type { MetricCheck, MilestoneData } from './metrics-tracking';

// ---- Supabase chain builder (mirrors contribution.test.ts pattern) ----

function buildChain(result: { data?: unknown; error?: unknown }): Record<string, unknown> {
  const chain: Record<string, unknown> = {};
  const self = () => chain;
  chain.select = vi.fn().mockImplementation(self);
  chain.insert = vi.fn().mockImplementation(self);
  chain.update = vi.fn().mockImplementation(self);
  chain.upsert = vi.fn().mockImplementation(self);
  chain.eq = vi.fn().mockImplementation(self);
  chain.in = vi.fn().mockImplementation(self);
  chain.gte = vi.fn().mockImplementation(self);
  chain.lte = vi.fn().mockImplementation(self);
  chain.single = vi.fn().mockReturnValue(Promise.resolve(result));
  chain.then = (res: (v: unknown) => void, rej?: (e: unknown) => void) =>
    Promise.resolve(result).then(res, rej);
  return chain;
}

// ============================================================
// Pure function tests — computeStability
// ============================================================

describe('computeStability', () => {
  it('should return meetsTarget=false for empty array', () => {
    expect(computeStability([])).toEqual({ meetsTarget: false });
  });

  it('should return meetsTarget=true when all 4 weeks >= 3', () => {
    expect(computeStability([3, 4, 5, 3])).toEqual({ meetsTarget: true });
  });

  it('should return meetsTarget=false when any week < 3', () => {
    expect(computeStability([3, 2, 5, 3])).toEqual({ meetsTarget: false });
  });

  it('should return meetsTarget=false when fewer than 4 weeks', () => {
    expect(computeStability([5, 5, 5])).toEqual({ meetsTarget: false });
  });

  it('should return meetsTarget=true when more than 4 weeks all >= 3', () => {
    expect(computeStability([3, 3, 3, 3, 4])).toEqual({ meetsTarget: true });
  });
});

// ============================================================
// Pure function tests — computeFluency
// ============================================================

describe('computeFluency', () => {
  it('should return averageRevisions=0 for empty array', () => {
    expect(computeFluency([])).toEqual({ averageRevisions: 0 });
  });

  it('should compute average of revision counts', () => {
    expect(computeFluency([2, 4, 6])).toEqual({ averageRevisions: 4 });
  });

  it('should handle single revision count', () => {
    expect(computeFluency([5])).toEqual({ averageRevisions: 5 });
  });
});

// ============================================================
// Pure function tests — computeCoverage
// ============================================================

describe('computeCoverage', () => {
  it('should return ratio >= 0.1 as meetsTarget=true', () => {
    const result = computeCoverage(100, 500);
    expect(result.ratio).toBeCloseTo(0.2);
    expect(result.meetsTarget).toBe(true);
  });

  it('should return ratio < 0.1 as meetsTarget=false', () => {
    const result = computeCoverage(5, 1000);
    expect(result.ratio).toBeCloseTo(0.005);
    expect(result.meetsTarget).toBe(false);
  });

  it('should return exactly 0.1 as meetsTarget=true', () => {
    const result = computeCoverage(10, 100);
    expect(result.ratio).toBeCloseTo(0.1);
    expect(result.meetsTarget).toBe(true);
  });

  it('should handle zero aiDividends with positive revenue', () => {
    const result = computeCoverage(100, 0);
    expect(result.ratio).toBe(Infinity);
    expect(result.meetsTarget).toBe(true);
  });

  it('should handle zero aiDividends and zero revenue', () => {
    const result = computeCoverage(0, 0);
    expect(result.ratio).toBe(0);
    expect(result.meetsTarget).toBe(false);
  });
});

// ============================================================
// Pure function tests — computeInterventionRate
// ============================================================

describe('computeInterventionRate', () => {
  it('should return ratePerWeek=0 for zero weeks', () => {
    expect(computeInterventionRate(5, 0)).toEqual({ ratePerWeek: 0 });
  });

  it('should compute interventions / weeks', () => {
    expect(computeInterventionRate(8, 4)).toEqual({ ratePerWeek: 2 });
  });

  it('should handle zero interventions', () => {
    expect(computeInterventionRate(0, 4)).toEqual({ ratePerWeek: 0 });
  });
});

describe('computeRatio', () => {
  it('should return 0 when denominator is zero or negative', () => {
    expect(computeRatio(5, 0)).toBe(0);
    expect(computeRatio(5, -1)).toBe(0);
  });

  it('should compute numerator / denominator for positive denominator', () => {
    expect(computeRatio(2, 4)).toBe(0.5);
  });
});

describe('computeActivityScore', () => {
  it('should return 0 when task and workflow counts are zero', () => {
    expect(computeActivityScore(0, 0)).toBe(0);
  });

  it('should cap signals and return at most 100', () => {
    expect(computeActivityScore(100, 100)).toBe(100);
  });
});

// ============================================================
// Pure function tests — generateAlerts
// ============================================================

describe('generateAlerts', () => {
  it('should return empty array when all metrics meet threshold', () => {
    const metrics: MetricCheck[] = [
      { metricName: 'stability', currentValue: 5, threshold: 3, organizationId: 'org1' },
    ];
    expect(generateAlerts(metrics)).toEqual([]);
  });

  it('should generate warning when value < threshold but >= 50%', () => {
    const metrics: MetricCheck[] = [
      { metricName: 'stability', currentValue: 2, threshold: 3, organizationId: 'org1' },
    ];
    const alerts = generateAlerts(metrics);
    expect(alerts).toHaveLength(1);
    expect(alerts[0].severity).toBe('warning');
    expect(alerts[0].metricName).toBe('stability');
    expect(alerts[0].currentValue).toBe(2);
    expect(alerts[0].threshold).toBe(3);
    expect(alerts[0].organizationId).toBe('org1');
  });

  it('should generate critical when value < 50% of threshold', () => {
    const metrics: MetricCheck[] = [
      { metricName: 'coverage', currentValue: 0.01, threshold: 0.1, organizationId: 'org1' },
    ];
    const alerts = generateAlerts(metrics);
    expect(alerts).toHaveLength(1);
    expect(alerts[0].severity).toBe('critical');
  });

  it('should generate multiple alerts for multiple failing metrics', () => {
    const metrics: MetricCheck[] = [
      { metricName: 'stability', currentValue: 1, threshold: 3, organizationId: 'org1' },
      { metricName: 'coverage', currentValue: 0.2, threshold: 0.1, organizationId: 'org1' },
      { metricName: 'intervention', currentValue: 0.3, threshold: 1, organizationId: 'org2' },
    ];
    const alerts = generateAlerts(metrics);
    expect(alerts).toHaveLength(2); // stability and intervention fail
  });

  it('should return empty array for empty metrics', () => {
    expect(generateAlerts([])).toEqual([]);
  });
});

// ============================================================
// getContentOutputStability
// ============================================================

describe('getContentOutputStability', () => {
  beforeEach(() => vi.clearAllMocks());

  it('should fetch weekly outputs and compute stability', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({
        data: [
          { value: '3', recorded_at: '2024-06-01' },
          { value: '4', recorded_at: '2024-06-08' },
          { value: '5', recorded_at: '2024-06-15' },
          { value: '3', recorded_at: '2024-06-22' },
        ],
        error: null,
      }),
    );

    const result = await getContentOutputStability('org1');
    expect(result.orgId).toBe('org1');
    expect(result.weeklyOutputs).toEqual([3, 4, 5, 3]);
    expect(result.meetsTarget).toBe(true);
    expect(mockFrom).toHaveBeenCalledWith('metric_snapshots');
  });

  it('should return meetsTarget=false when data is insufficient', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({ data: [{ value: '5', recorded_at: '2024-06-01' }], error: null }),
    );

    const result = await getContentOutputStability('org1');
    expect(result.meetsTarget).toBe(false);
  });

  it('should throw on Supabase error', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({ data: null, error: { message: 'db error' } }),
    );

    await expect(getContentOutputStability('org1')).rejects.toThrow(
      'Failed to fetch content output stability',
    );
  });
});

// ============================================================
// getCollaborationFluency
// ============================================================

describe('getCollaborationFluency', () => {
  beforeEach(() => vi.clearAllMocks());

  it('should fetch revision counts and compute average', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({
        data: [{ value: '2' }, { value: '4' }, { value: '6' }],
        error: null,
      }),
    );

    const result = await getCollaborationFluency('org1');
    expect(result.orgId).toBe('org1');
    expect(result.averageRevisions).toBe(4);
  });

  it('should return 0 for empty data', async () => {
    mockFrom.mockReturnValueOnce(buildChain({ data: [], error: null }));

    const result = await getCollaborationFluency('org1');
    expect(result.averageRevisions).toBe(0);
  });

  it('should throw on Supabase error', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({ data: null, error: { message: 'db error' } }),
    );

    await expect(getCollaborationFluency('org1')).rejects.toThrow(
      'Failed to fetch collaboration fluency',
    );
  });
});

// ============================================================
// getRevenueCoverage
// ============================================================

describe('getRevenueCoverage', () => {
  beforeEach(() => vi.clearAllMocks());

  it('should compute coverage ratio from revenue and dividends', async () => {
    // First call: external_revenue
    mockFrom.mockReturnValueOnce(
      buildChain({ data: [{ value: '100' }], error: null }),
    );
    // Second call: ai_dividends
    mockFrom.mockReturnValueOnce(
      buildChain({ data: [{ value: '500' }], error: null }),
    );

    const result = await getRevenueCoverage('org1');
    expect(result.orgId).toBe('org1');
    expect(result.externalRevenue).toBe(100);
    expect(result.aiDividends).toBe(500);
    expect(result.ratio).toBeCloseTo(0.2);
    expect(result.meetsTarget).toBe(true);
  });

  it('should throw on revenue fetch error', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({ data: null, error: { message: 'revenue error' } }),
    );

    await expect(getRevenueCoverage('org1')).rejects.toThrow('Failed to fetch revenue data');
  });

  it('should throw on dividend fetch error', async () => {
    mockFrom.mockReturnValueOnce(buildChain({ data: [], error: null }));
    mockFrom.mockReturnValueOnce(
      buildChain({ data: null, error: { message: 'dividend error' } }),
    );

    await expect(getRevenueCoverage('org1')).rejects.toThrow('Failed to fetch dividend data');
  });
});

// ============================================================
// getHumanInterventionFrequency
// ============================================================

describe('getHumanInterventionFrequency', () => {
  beforeEach(() => vi.clearAllMocks());

  it('should compute intervention rate', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({
        data: [{ value: '2' }, { value: '1' }, { value: '3' }, { value: '2' }],
        error: null,
      }),
    );

    const result = await getHumanInterventionFrequency('org1');
    expect(result.orgId).toBe('org1');
    expect(result.totalInterventions).toBe(8);
    expect(result.weeks).toBe(4);
    expect(result.ratePerWeek).toBe(2);
  });

  it('should default to 1 week when no data', async () => {
    mockFrom.mockReturnValueOnce(buildChain({ data: [], error: null }));

    const result = await getHumanInterventionFrequency('org1');
    expect(result.totalInterventions).toBe(0);
    expect(result.weeks).toBe(1);
    expect(result.ratePerWeek).toBe(0);
  });

  it('should throw on Supabase error', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({ data: null, error: { message: 'db error' } }),
    );

    await expect(getHumanInterventionFrequency('org1')).rejects.toThrow(
      'Failed to fetch intervention data',
    );
  });
});

// ============================================================
// getOrganizationTaskQualityMetrics / getOrganizationDashboardMetrics
// ============================================================

describe('getOrganizationTaskQualityMetrics', () => {
  beforeEach(() => vi.clearAllMocks());

  it('should compute task quality metrics from assignments, deliveries, and feedback', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({ data: [{ id: 'emp1' }, { id: 'emp2' }], error: null }),
    );
    mockFrom.mockReturnValueOnce(
      buildChain({
        data: [
          {
            task_id: 'task1',
            payload: { deadline: '2026-03-20T10:00:00Z' },
            created_at: '2026-03-19T08:00:00Z',
          },
          {
            task_id: 'task2',
            payload: { deadline: '2026-03-20T10:00:00Z' },
            created_at: '2026-03-19T08:00:00Z',
          },
        ],
        error: null,
      }),
    );
    mockFrom.mockReturnValueOnce(
      buildChain({
        data: [
          {
            task_id: 'task1',
            payload: { deliveryTime: '2026-03-20T09:00:00Z', revisionRound: 1 },
            created_at: '2026-03-20T09:00:00Z',
          },
          {
            task_id: 'task2',
            payload: { deliveryTime: '2026-03-20T12:00:00Z', revisionRound: 2 },
            created_at: '2026-03-20T12:00:00Z',
          },
        ],
        error: null,
      }),
    );
    mockFrom.mockReturnValueOnce(
      buildChain({
        data: [
          {
            task_id: 'task1',
            payload: { acceptanceStatus: 'accepted' },
            created_at: '2026-03-20T09:10:00Z',
          },
          {
            task_id: 'task2',
            payload: { acceptanceStatus: 'rejected' },
            created_at: '2026-03-20T12:10:00Z',
          },
        ],
        error: null,
      }),
    );

    const result = await getOrganizationTaskQualityMetrics('org1');
    expect(result.taskCount).toBe(2);
    expect(result.onTimeDeliveryRate).toBe(0.5);
    expect(result.firstPassAcceptanceRate).toBe(0.5);
    expect(result.rejectRate).toBe(0.5);
    expect(result.averageRevisionRounds).toBe(1.5);
  });
});

// ============================================================
// checkThresholds
// ============================================================

describe('checkThresholds', () => {
  beforeEach(() => vi.clearAllMocks());

  it('should fetch orgs, compute metrics, and return alerts', async () => {
    // 1. organizations query
    mockFrom.mockReturnValueOnce(buildChain({ data: [{ id: 'org1' }], error: null }));
    // 2. stability: metric_snapshots for weekly_content_output
    mockFrom.mockReturnValueOnce(
      buildChain({
        data: [
          { value: '1', recorded_at: '2024-06-01' },
          { value: '1', recorded_at: '2024-06-08' },
          { value: '1', recorded_at: '2024-06-15' },
          { value: '1', recorded_at: '2024-06-22' },
        ],
        error: null,
      }),
    );
    // 3. coverage: external_revenue
    mockFrom.mockReturnValueOnce(buildChain({ data: [{ value: '5' }], error: null }));
    // 4. coverage: ai_dividends
    mockFrom.mockReturnValueOnce(buildChain({ data: [{ value: '1000' }], error: null }));
    // 5. intervention: human_intervention
    mockFrom.mockReturnValueOnce(
      buildChain({ data: [{ value: '1' }], error: null }),
    );
    // 6. governance events
    mockFrom.mockReturnValueOnce(
      buildChain({ data: [{ status: 'escalated_to_founder' }], error: null }),
    );
    // 7. alerts insert
    mockFrom.mockReturnValueOnce(buildChain({ data: null, error: null }));

    const alerts = await checkThresholds();
    // stability avg = 1 < 3 → alert
    // coverage ratio = 0.005 < 0.1 → alert
    // intervention: 1 intervention / 1 week → rate=1, inverted=1, threshold=1 → no alert
    expect(alerts.length).toBeGreaterThanOrEqual(2);
    expect(mockFrom).toHaveBeenCalledWith('organizations');
    expect(mockFrom).toHaveBeenCalledWith('alerts');
  });

  it('should return empty alerts when all metrics meet thresholds', async () => {
    // 1. organizations query
    mockFrom.mockReturnValueOnce(buildChain({ data: [{ id: 'org1' }], error: null }));
    // 2. stability: 4 weeks all >= 3
    mockFrom.mockReturnValueOnce(
      buildChain({
        data: [
          { value: '5', recorded_at: '2024-06-01' },
          { value: '4', recorded_at: '2024-06-08' },
          { value: '3', recorded_at: '2024-06-15' },
          { value: '6', recorded_at: '2024-06-22' },
        ],
        error: null,
      }),
    );
    // 3. coverage: external_revenue
    mockFrom.mockReturnValueOnce(buildChain({ data: [{ value: '200' }], error: null }));
    // 4. coverage: ai_dividends
    mockFrom.mockReturnValueOnce(buildChain({ data: [{ value: '500' }], error: null }));
    // 5. intervention: low rate
    mockFrom.mockReturnValueOnce(
      buildChain({ data: [{ value: '0' }], error: null }),
    );
    // 6. governance events
    mockFrom.mockReturnValueOnce(
      buildChain({ data: [{ status: 'internal_resolved' }], error: null }),
    );

    const alerts = await checkThresholds();
    expect(alerts).toEqual([]);
  });

  it('should throw when organizations fetch fails', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({ data: null, error: { message: 'org error' } }),
    );

    await expect(checkThresholds()).rejects.toThrow('Failed to fetch organizations');
  });
});

// ============================================================
// getDashboardData
// ============================================================

describe('getDashboardData', () => {
  beforeEach(() => vi.clearAllMocks());

  it('should aggregate all metrics for all orgs including milestone', async () => {
    // 1. organizations (for getDashboardData)
    mockFrom.mockReturnValueOnce(buildChain({ data: [{ id: 'org1' }], error: null }));
    // 2. stability
    mockFrom.mockReturnValueOnce(
      buildChain({
        data: [
          { value: '3', recorded_at: '2024-06-01' },
          { value: '3', recorded_at: '2024-06-08' },
          { value: '3', recorded_at: '2024-06-15' },
          { value: '3', recorded_at: '2024-06-22' },
        ],
        error: null,
      }),
    );
    // 3. fluency
    mockFrom.mockReturnValueOnce(
      buildChain({ data: [{ value: '2' }, { value: '3' }], error: null }),
    );
    // 4. coverage: external_revenue
    mockFrom.mockReturnValueOnce(buildChain({ data: [{ value: '100' }], error: null }));
    // 5. coverage: ai_dividends
    mockFrom.mockReturnValueOnce(buildChain({ data: [{ value: '500' }], error: null }));
    // 6. intervention
    mockFrom.mockReturnValueOnce(
      buildChain({ data: [{ value: '1' }], error: null }),
    );
    // 7. checkThresholds → organizations
    mockFrom.mockReturnValueOnce(buildChain({ data: [{ id: 'org1' }], error: null }));
    // 8. checkThresholds → stability
    mockFrom.mockReturnValueOnce(
      buildChain({
        data: [
          { value: '3', recorded_at: '2024-06-01' },
          { value: '3', recorded_at: '2024-06-08' },
          { value: '3', recorded_at: '2024-06-15' },
          { value: '3', recorded_at: '2024-06-22' },
        ],
        error: null,
      }),
    );
    // 9. checkThresholds → coverage: external_revenue
    mockFrom.mockReturnValueOnce(buildChain({ data: [{ value: '100' }], error: null }));
    // 10. checkThresholds → coverage: ai_dividends
    mockFrom.mockReturnValueOnce(buildChain({ data: [{ value: '500' }], error: null }));
    // 11. checkThresholds → intervention
    mockFrom.mockReturnValueOnce(
      buildChain({ data: [{ value: '1' }], error: null }),
    );
    // 12. checkThresholds → governance events
    mockFrom.mockReturnValueOnce(
      buildChain({ data: [{ status: 'internal_resolved' }], error: null }),
    );
    // 13. getMilestoneData → getActiveOrganizationCount (organizations with status=active)
    mockFrom.mockReturnValueOnce(buildChain({ data: [{ id: 'org1' }], error: null }));
    // 14. getMilestoneData → getEmployeesPerOrganization → organizations
    mockFrom.mockReturnValueOnce(buildChain({ data: [{ id: 'org1' }], error: null }));
    // 15. getMilestoneData → getEmployeesPerOrganization → ai_employees for org1
    mockFrom.mockReturnValueOnce(buildChain({ data: [{ id: 'e1' }, { id: 'e2' }, { id: 'e3' }], error: null }));
    // 16. getMilestoneData → getMonthlyCompletedWorkflows
    mockFrom.mockReturnValueOnce(buildChain({ data: [{ value: '30' }], error: null }));
    // 17. getMilestoneData → getTotalWorkflowOutputs
    mockFrom.mockReturnValueOnce(buildChain({ data: [{ value: '500000' }], error: null }));
    // 18. getMilestoneData → getBreakEvenOrganizationCount → organizations
    mockFrom.mockReturnValueOnce(buildChain({ data: [{ id: 'org1' }], error: null }));
    // 19. getBreakEvenOrganizationCount → getRevenueCoverage → external_revenue
    mockFrom.mockReturnValueOnce(buildChain({ data: [{ value: '100' }], error: null }));
    // 20. getBreakEvenOrganizationCount → getRevenueCoverage → ai_dividends
    mockFrom.mockReturnValueOnce(buildChain({ data: [{ value: '500' }], error: null }));
    // 21. getMilestoneData → getMemoryBankUsage
    mockFrom.mockReturnValueOnce(buildChain({ data: Array.from({ length: 50 }, (_, i) => ({ id: `op${i}` })), error: null }));
    // 22. getMilestoneData → organizations for intervention rate
    mockFrom.mockReturnValueOnce(buildChain({ data: [{ id: 'org1' }], error: null }));
    // 23. getMilestoneData → getHumanInterventionFrequency for org1
    mockFrom.mockReturnValueOnce(buildChain({ data: [{ value: '1' }], error: null }));

    const dashboard = await getDashboardData();
    expect(dashboard.stability).toHaveLength(1);
    expect(dashboard.stability[0].orgId).toBe('org1');
    expect(dashboard.fluency).toHaveLength(1);
    expect(dashboard.fluency[0].averageRevisions).toBe(2.5);
    expect(dashboard.coverage).toHaveLength(1);
    expect(dashboard.coverage[0].ratio).toBeCloseTo(0.2);
    expect(dashboard.intervention).toHaveLength(1);
    expect(dashboard.milestone).toBeDefined();
    expect(dashboard.milestone!.activeOrganizationCount).toBe(1);
    expect(dashboard.milestone!.employeesPerOrganization).toHaveLength(1);
    expect(dashboard.milestone!.employeesPerOrganization[0].employeeCount).toBe(3);
    expect(dashboard.milestone!.monthlyCompletedWorkflows).toBe(30);
  });

  it('should throw when organizations fetch fails', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({ data: null, error: { message: 'org error' } }),
    );

    await expect(getDashboardData()).rejects.toThrow('Failed to fetch organizations');
  });
});

// ============================================================
// subscribeToDashboardUpdates
// ============================================================

describe('subscribeToDashboardUpdates', () => {
  beforeEach(() => vi.clearAllMocks());

  it('should subscribe to metric_snapshots changes and return unsubscribe', async () => {
    const mockSubscribe = vi.fn();
    const mockOn = vi.fn().mockReturnValue({ subscribe: mockSubscribe });
    const channelObj = { on: mockOn };
    mockChannel.mockReturnValue({ on: mockOn });
    mockSubscribe.mockReturnValue(channelObj);

    const callback = vi.fn();
    const result = await subscribeToDashboardUpdates(callback);

    expect(mockChannel).toHaveBeenCalledWith('metric-snapshots-changes');
    expect(mockOn).toHaveBeenCalledWith(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'metric_snapshots' },
      expect.any(Function),
    );

    result.unsubscribe();
    expect(mockRemoveChannel).toHaveBeenCalled();
  });
});

// ============================================================
// isWithinEmployeeRange (pure)
// ============================================================

describe('isWithinEmployeeRange', () => {
  it('should return true when count is within range', () => {
    expect(isWithinEmployeeRange(3, 3, 5)).toBe(true);
    expect(isWithinEmployeeRange(4, 3, 5)).toBe(true);
    expect(isWithinEmployeeRange(5, 3, 5)).toBe(true);
  });

  it('should return false when count is below range', () => {
    expect(isWithinEmployeeRange(2, 3, 5)).toBe(false);
    expect(isWithinEmployeeRange(0, 3, 5)).toBe(false);
  });

  it('should return false when count is above range', () => {
    expect(isWithinEmployeeRange(6, 3, 5)).toBe(false);
    expect(isWithinEmployeeRange(10, 3, 5)).toBe(false);
  });
});

// ============================================================
// computeMilestoneAlerts (pure)
// ============================================================

describe('computeMilestoneAlerts', () => {
  const baseMilestone: MilestoneData = {
    activeOrganizationCount: 10,
    employeesPerOrganization: [],
    monthlyCompletedWorkflows: 100,
    totalWorkflowOutputs: 2_000_000,
    breakEvenOrganizationCount: 5,
    memoryBankUsage: 200,
    humanInterventionRate: 0.5,
  };

  it('should return empty alerts when all milestones are met', () => {
    expect(computeMilestoneAlerts(baseMilestone)).toEqual([]);
  });

  it('should alert when active organizations < 5', () => {
    const alerts = computeMilestoneAlerts({ ...baseMilestone, activeOrganizationCount: 3 });
    expect(alerts).toHaveLength(1);
    expect(alerts[0].metricName).toBe('active_organization_count');
    expect(alerts[0].severity).toBe('warning');
  });

  it('should alert critical when active organizations < 2.5', () => {
    const alerts = computeMilestoneAlerts({ ...baseMilestone, activeOrganizationCount: 2 });
    expect(alerts).toHaveLength(1);
    expect(alerts[0].severity).toBe('critical');
  });

  it('should alert when monthly content output < 50', () => {
    const alerts = computeMilestoneAlerts({ ...baseMilestone, monthlyCompletedWorkflows: 30 });
    expect(alerts).toHaveLength(1);
    expect(alerts[0].metricName).toBe('monthly_completed_workflows');
    expect(alerts[0].severity).toBe('warning');
  });

  it('should alert when total readership < 1,000,000', () => {
    const alerts = computeMilestoneAlerts({ ...baseMilestone, totalWorkflowOutputs: 400_000 });
    expect(alerts).toHaveLength(1);
    expect(alerts[0].metricName).toBe('total_workflow_outputs');
    expect(alerts[0].severity).toBe('critical');
  });

  it('should alert when break-even organizations < 2', () => {
    const alerts = computeMilestoneAlerts({ ...baseMilestone, breakEvenOrganizationCount: 1 });
    expect(alerts).toHaveLength(1);
    expect(alerts[0].metricName).toBe('break_even_organization_count');
    expect(alerts[0].severity).toBe('warning');
  });

  it('should alert when memory bank usage < 100', () => {
    const alerts = computeMilestoneAlerts({ ...baseMilestone, memoryBankUsage: 40 });
    expect(alerts).toHaveLength(1);
    expect(alerts[0].metricName).toBe('memory_bank_usage');
    expect(alerts[0].severity).toBe('critical');
  });

  it('should alert when human intervention rate > 1', () => {
    const alerts = computeMilestoneAlerts({ ...baseMilestone, humanInterventionRate: 1.5 });
    expect(alerts).toHaveLength(1);
    expect(alerts[0].metricName).toBe('milestone_human_intervention_rate');
    expect(alerts[0].severity).toBe('warning');
  });

  it('should alert critical when human intervention rate > 2', () => {
    const alerts = computeMilestoneAlerts({ ...baseMilestone, humanInterventionRate: 3 });
    expect(alerts).toHaveLength(1);
    expect(alerts[0].severity).toBe('critical');
  });

  it('should generate multiple alerts when multiple milestones fail', () => {
    const alerts = computeMilestoneAlerts({
      ...baseMilestone,
      activeOrganizationCount: 1,
      monthlyCompletedWorkflows: 10,
      memoryBankUsage: 20,
    });
    expect(alerts).toHaveLength(3);
  });
});

// ============================================================
// getActiveOrganizationCount
// ============================================================

describe('getActiveOrganizationCount', () => {
  beforeEach(() => vi.clearAllMocks());

  it('should return count of active organizations', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({ data: [{ id: 'org1' }, { id: 'org2' }, { id: 'org3' }], error: null }),
    );

    const count = await getActiveOrganizationCount();
    expect(count).toBe(3);
    expect(mockFrom).toHaveBeenCalledWith('organizations');
  });

  it('should return 0 when no active organizations', async () => {
    mockFrom.mockReturnValueOnce(buildChain({ data: [], error: null }));

    const count = await getActiveOrganizationCount();
    expect(count).toBe(0);
  });

  it('should throw on Supabase error', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({ data: null, error: { message: 'db error' } }),
    );

    await expect(getActiveOrganizationCount()).rejects.toThrow(
      'Failed to fetch active organizations',
    );
  });
});

// ============================================================
// getEmployeesPerOrganization
// ============================================================

describe('getEmployeesPerOrganization', () => {
  beforeEach(() => vi.clearAllMocks());

  it('should return employee counts per org with meetsTarget', async () => {
    // 1. organizations
    mockFrom.mockReturnValueOnce(
      buildChain({ data: [{ id: 'org1' }], error: null }),
    );
    // 2. ai_employees for org1
    mockFrom.mockReturnValueOnce(
      buildChain({ data: [{ id: 'e1' }, { id: 'e2' }, { id: 'e3' }, { id: 'e4' }], error: null }),
    );

    const result = await getEmployeesPerOrganization();
    expect(result).toHaveLength(1);
    expect(result[0].orgId).toBe('org1');
    expect(result[0].employeeCount).toBe(4);
    expect(result[0].meetsTarget).toBe(true);
  });

  it('should mark meetsTarget=false when count < 3', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({ data: [{ id: 'org1' }], error: null }),
    );
    mockFrom.mockReturnValueOnce(
      buildChain({ data: [{ id: 'e1' }], error: null }),
    );

    const result = await getEmployeesPerOrganization();
    expect(result[0].employeeCount).toBe(1);
    expect(result[0].meetsTarget).toBe(false);
  });

  it('should mark meetsTarget=false when count > 5', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({ data: [{ id: 'org1' }], error: null }),
    );
    mockFrom.mockReturnValueOnce(
      buildChain({ data: Array.from({ length: 7 }, (_, i) => ({ id: `e${i}` })), error: null }),
    );

    const result = await getEmployeesPerOrganization();
    expect(result[0].employeeCount).toBe(7);
    expect(result[0].meetsTarget).toBe(false);
  });

  it('should throw on organizations fetch error', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({ data: null, error: { message: 'org error' } }),
    );

    await expect(getEmployeesPerOrganization()).rejects.toThrow('Failed to fetch organizations');
  });

  it('should throw on employees fetch error', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({ data: [{ id: 'org1' }], error: null }),
    );
    mockFrom.mockReturnValueOnce(
      buildChain({ data: null, error: { message: 'emp error' } }),
    );

    await expect(getEmployeesPerOrganization()).rejects.toThrow('Failed to fetch employees');
  });
});

// ============================================================
// getMonthlyCompletedWorkflows
// ============================================================

describe('getMonthlyCompletedWorkflows', () => {
  beforeEach(() => vi.clearAllMocks());

  it('should sum workflow_completed values from last 30 days', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({ data: [{ value: '20' }, { value: '15' }, { value: '10' }], error: null }),
    );

    const count = await getMonthlyCompletedWorkflows();
    expect(count).toBe(45);
    expect(mockFrom).toHaveBeenCalledWith('metric_snapshots');
  });

  it('should return 0 when no data', async () => {
    mockFrom.mockReturnValueOnce(buildChain({ data: [], error: null }));

    const count = await getMonthlyCompletedWorkflows();
    expect(count).toBe(0);
  });

  it('should throw on Supabase error', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({ data: null, error: { message: 'db error' } }),
    );

    await expect(getMonthlyCompletedWorkflows()).rejects.toThrow(
      'Failed to fetch monthly completed workflows',
    );
  });
});

// ============================================================
// getTotalWorkflowOutputs
// ============================================================

describe('getTotalWorkflowOutputs', () => {
  beforeEach(() => vi.clearAllMocks());

  it('should sum workflow_outputs values from last 30 days', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({ data: [{ value: '500000' }, { value: '300000' }], error: null }),
    );

    const count = await getTotalWorkflowOutputs();
    expect(count).toBe(800000);
  });

  it('should return 0 when no data', async () => {
    mockFrom.mockReturnValueOnce(buildChain({ data: [], error: null }));

    const count = await getTotalWorkflowOutputs();
    expect(count).toBe(0);
  });

  it('should throw on Supabase error', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({ data: null, error: { message: 'db error' } }),
    );

    await expect(getTotalWorkflowOutputs()).rejects.toThrow('Failed to fetch total workflow outputs');
  });
});

// ============================================================
// getBreakEvenOrganizationCount
// ============================================================

describe('getBreakEvenOrganizationCount', () => {
  beforeEach(() => vi.clearAllMocks());

  it('should count orgs where revenue covers dividends', async () => {
    // 1. organizations
    mockFrom.mockReturnValueOnce(
      buildChain({ data: [{ id: 'org1' }, { id: 'org2' }], error: null }),
    );
    // 2. org1 revenue
    mockFrom.mockReturnValueOnce(buildChain({ data: [{ value: '1000' }], error: null }));
    // 3. org1 dividends
    mockFrom.mockReturnValueOnce(buildChain({ data: [{ value: '500' }], error: null }));
    // 4. org2 revenue
    mockFrom.mockReturnValueOnce(buildChain({ data: [{ value: '10' }], error: null }));
    // 5. org2 dividends
    mockFrom.mockReturnValueOnce(buildChain({ data: [{ value: '500' }], error: null }));

    const count = await getBreakEvenOrganizationCount();
    // org1: ratio=2.0 >= 1.0 → break-even; org2: ratio=0.02 < 1.0 → not
    expect(count).toBe(1);
  });

  it('should throw on organizations fetch error', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({ data: null, error: { message: 'org error' } }),
    );

    await expect(getBreakEvenOrganizationCount()).rejects.toThrow('Failed to fetch organizations');
  });
});

// ============================================================
// getMemoryBankUsage
// ============================================================

describe('getMemoryBankUsage', () => {
  beforeEach(() => vi.clearAllMocks());

  it('should return count of memory operations', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({ data: [{ id: '1' }, { id: '2' }, { id: '3' }], error: null }),
    );

    const count = await getMemoryBankUsage();
    expect(count).toBe(3);
    expect(mockFrom).toHaveBeenCalledWith('memory_operations');
  });

  it('should return 0 when no operations', async () => {
    mockFrom.mockReturnValueOnce(buildChain({ data: [], error: null }));

    const count = await getMemoryBankUsage();
    expect(count).toBe(0);
  });

  it('should throw on Supabase error', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({ data: null, error: { message: 'db error' } }),
    );

    await expect(getMemoryBankUsage()).rejects.toThrow('Failed to fetch memory bank usage');
  });
});

// ============================================================
// getMilestoneData
// ============================================================

describe('getMilestoneData', () => {
  beforeEach(() => vi.clearAllMocks());

  it('should aggregate all milestone metrics', async () => {
    // 1. getActiveOrganizationCount → organizations
    mockFrom.mockReturnValueOnce(
      buildChain({ data: [{ id: 'org1' }, { id: 'org2' }], error: null }),
    );
    // 2. getEmployeesPerOrganization → organizations
    mockFrom.mockReturnValueOnce(
      buildChain({ data: [{ id: 'org1' }, { id: 'org2' }], error: null }),
    );
    // 3. employees for org1
    mockFrom.mockReturnValueOnce(
      buildChain({ data: [{ id: 'e1' }, { id: 'e2' }, { id: 'e3' }], error: null }),
    );
    // 4. employees for org2
    mockFrom.mockReturnValueOnce(
      buildChain({ data: [{ id: 'e4' }, { id: 'e5' }], error: null }),
    );
    // 5. getMonthlyCompletedWorkflows
    mockFrom.mockReturnValueOnce(
      buildChain({ data: [{ value: '60' }], error: null }),
    );
    // 6. getTotalWorkflowOutputs
    mockFrom.mockReturnValueOnce(
      buildChain({ data: [{ value: '1500000' }], error: null }),
    );
    // 7. getBreakEvenOrganizationCount → organizations
    mockFrom.mockReturnValueOnce(
      buildChain({ data: [{ id: 'org1' }, { id: 'org2' }], error: null }),
    );
    // 8. org1 revenue
    mockFrom.mockReturnValueOnce(buildChain({ data: [{ value: '1000' }], error: null }));
    // 9. org1 dividends
    mockFrom.mockReturnValueOnce(buildChain({ data: [{ value: '500' }], error: null }));
    // 10. org2 revenue
    mockFrom.mockReturnValueOnce(buildChain({ data: [{ value: '100' }], error: null }));
    // 11. org2 dividends
    mockFrom.mockReturnValueOnce(buildChain({ data: [{ value: '500' }], error: null }));
    // 12. getMemoryBankUsage
    mockFrom.mockReturnValueOnce(
      buildChain({ data: Array.from({ length: 120 }, (_, i) => ({ id: `op${i}` })), error: null }),
    );
    // 13. getMilestoneData → organizations for intervention rate
    mockFrom.mockReturnValueOnce(
      buildChain({ data: [{ id: 'org1' }, { id: 'org2' }], error: null }),
    );
    // 14. intervention for org1
    mockFrom.mockReturnValueOnce(
      buildChain({ data: [{ value: '1' }], error: null }),
    );
    // 15. intervention for org2
    mockFrom.mockReturnValueOnce(
      buildChain({ data: [{ value: '0' }], error: null }),
    );

    const milestone = await getMilestoneData();
    expect(milestone.activeOrganizationCount).toBe(2);
    expect(milestone.employeesPerOrganization).toHaveLength(2);
    expect(milestone.employeesPerOrganization[0].meetsTarget).toBe(true); // 3 employees
    expect(milestone.employeesPerOrganization[1].meetsTarget).toBe(false); // 2 employees
    expect(milestone.monthlyCompletedWorkflows).toBe(60);
    expect(milestone.totalWorkflowOutputs).toBe(1500000);
    expect(milestone.breakEvenOrganizationCount).toBe(1); // only org1 has ratio >= 1.0
    expect(milestone.memoryBankUsage).toBe(120);
    expect(milestone.humanInterventionRate).toBe(0.5); // (1+0)/2
  });
});
