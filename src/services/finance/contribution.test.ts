// ============================================================
// ContributionService — Unit Tests
// Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6
// ============================================================

import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockFrom = vi.hoisted(() => vi.fn());

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServer: vi.fn().mockResolvedValue({ from: mockFrom }),
}));

import {
  recordParticipation,
  setCoefficient,
  getCoefficients,
  calculateTotals,
  getContributionReport,
  recalculate,
  computeEmployeeTotals,
} from './contribution';
import type { ParticipationRecord } from './contribution';

// ---- Supabase chain builder (mirrors finance.test.ts pattern) ----

function buildChain(result: { data?: unknown; error?: unknown }): Record<string, unknown> {
  const chain: Record<string, unknown> = {};
  const self = () => chain;
  chain.select = vi.fn().mockImplementation(self);
  chain.insert = vi.fn().mockImplementation(self);
  chain.update = vi.fn().mockImplementation(self);
  chain.upsert = vi.fn().mockImplementation(self);
  chain.eq = vi.fn().mockImplementation(self);
  chain.gte = vi.fn().mockImplementation(self);
  chain.lte = vi.fn().mockImplementation(self);
  chain.single = vi.fn().mockReturnValue(Promise.resolve(result));
  chain.then = (res: (v: unknown) => void, rej?: (e: unknown) => void) =>
    Promise.resolve(result).then(res, rej);
  return chain;
}

// ============================================================
// Pure function tests — computeEmployeeTotals
// ============================================================

describe('computeEmployeeTotals', () => {
  it('should return empty array for no records', () => {
    expect(computeEmployeeTotals([])).toEqual([]);
  });

  it('should aggregate a single employee with one participation type', () => {
    const records: ParticipationRecord[] = [
      { id: '1', taskId: 't1', employeeId: 'e1', organizationId: 'org1', participationType: 'executor', coefficient: 1.0, recordedAt: new Date() },
      { id: '2', taskId: 't2', employeeId: 'e1', organizationId: 'org1', participationType: 'executor', coefficient: 1.0, recordedAt: new Date() },
    ];
    const result = computeEmployeeTotals(records);
    expect(result).toHaveLength(1);
    expect(result[0].employeeId).toBe('e1');
    expect(result[0].totalCoefficient).toBe(2.0);
    expect(result[0].participationBreakdown).toHaveLength(1);
    expect(result[0].participationBreakdown[0]).toEqual({
      participationType: 'executor',
      count: 2,
      totalCoefficient: 2.0,
    });
  });

  it('should aggregate a single employee with multiple participation types', () => {
    const records: ParticipationRecord[] = [
      { id: '1', taskId: 't1', employeeId: 'e1', organizationId: 'org1', participationType: 'executor', coefficient: 1.0, recordedAt: new Date() },
      { id: '2', taskId: 't2', employeeId: 'e1', organizationId: 'org1', participationType: 'reviewer', coefficient: 0.3, recordedAt: new Date() },
    ];
    const result = computeEmployeeTotals(records);
    expect(result).toHaveLength(1);
    expect(result[0].totalCoefficient).toBeCloseTo(1.3);
    expect(result[0].participationBreakdown).toHaveLength(2);
  });

  it('should aggregate multiple employees correctly', () => {
    const records: ParticipationRecord[] = [
      { id: '1', taskId: 't1', employeeId: 'e1', organizationId: 'org1', participationType: 'executor', coefficient: 1.0, recordedAt: new Date() },
      { id: '2', taskId: 't1', employeeId: 'e2', organizationId: 'org1', participationType: 'reviewer', coefficient: 0.3, recordedAt: new Date() },
      { id: '3', taskId: 't2', employeeId: 'e1', organizationId: 'org1', participationType: 'visual_contributor', coefficient: 0.5, recordedAt: new Date() },
    ];
    const result = computeEmployeeTotals(records);
    expect(result).toHaveLength(2);

    const e1 = result.find((r) => r.employeeId === 'e1')!;
    const e2 = result.find((r) => r.employeeId === 'e2')!;

    expect(e1.totalCoefficient).toBeCloseTo(1.5);
    expect(e1.participationBreakdown).toHaveLength(2);
    expect(e2.totalCoefficient).toBeCloseTo(0.3);
    expect(e2.participationBreakdown).toHaveLength(1);
  });

  it('should handle all four participation types', () => {
    const records: ParticipationRecord[] = [
      { id: '1', taskId: 't1', employeeId: 'e1', organizationId: 'org1', participationType: 'initiator', coefficient: 0.2, recordedAt: new Date() },
      { id: '2', taskId: 't1', employeeId: 'e1', organizationId: 'org1', participationType: 'executor', coefficient: 1.0, recordedAt: new Date() },
      { id: '3', taskId: 't1', employeeId: 'e1', organizationId: 'org1', participationType: 'reviewer', coefficient: 0.3, recordedAt: new Date() },
      { id: '4', taskId: 't1', employeeId: 'e1', organizationId: 'org1', participationType: 'visual_contributor', coefficient: 0.5, recordedAt: new Date() },
    ];
    const result = computeEmployeeTotals(records);
    expect(result).toHaveLength(1);
    expect(result[0].totalCoefficient).toBeCloseTo(2.0);
    expect(result[0].participationBreakdown).toHaveLength(4);
  });
});

// ============================================================
// recordParticipation
// ============================================================

describe('recordParticipation', () => {
  beforeEach(() => vi.clearAllMocks());

  it('should reject when taskId is empty', async () => {
    await expect(
      recordParticipation({
        taskId: '',
        employeeId: 'e1',
        organizationId: 'org1',
        participationType: 'executor',
        timestamp: new Date(),
      }),
    ).rejects.toThrow('taskId is required');
  });

  it('should reject when employeeId is empty', async () => {
    await expect(
      recordParticipation({
        taskId: 't1',
        employeeId: '',
        organizationId: 'org1',
        participationType: 'executor',
        timestamp: new Date(),
      }),
    ).rejects.toThrow('employeeId is required');
  });

  it('should reject when organizationId is empty', async () => {
    await expect(
      recordParticipation({
        taskId: 't1',
        employeeId: 'e1',
        organizationId: '',
        participationType: 'executor',
        timestamp: new Date(),
      }),
    ).rejects.toThrow('organizationId is required');
  });

  it('should look up coefficient and insert participation record', async () => {
    // First call: coefficient_configs lookup
    mockFrom.mockReturnValueOnce(buildChain({ data: { coefficient: 1.0 }, error: null }));
    // Second call: participation_records insert
    mockFrom.mockReturnValueOnce(buildChain({ data: null, error: null }));

    await recordParticipation({
      taskId: 't1',
      employeeId: 'e1',
      organizationId: 'org1',
      participationType: 'executor',
      timestamp: new Date('2024-06-01T00:00:00Z'),
    });

    expect(mockFrom).toHaveBeenCalledWith('coefficient_configs');
    expect(mockFrom).toHaveBeenCalledWith('participation_records');
  });

  it('should throw when coefficient config not found', async () => {
    mockFrom.mockReturnValueOnce(buildChain({ data: null, error: { message: 'not found' } }));

    await expect(
      recordParticipation({
        taskId: 't1',
        employeeId: 'e1',
        organizationId: 'org1',
        participationType: 'executor',
        timestamp: new Date(),
      }),
    ).rejects.toThrow('Failed to find coefficient');
  });

  it('should throw when insert fails', async () => {
    mockFrom.mockReturnValueOnce(buildChain({ data: { coefficient: 1.0 }, error: null }));
    mockFrom.mockReturnValueOnce(buildChain({ data: null, error: { message: 'insert error' } }));

    await expect(
      recordParticipation({
        taskId: 't1',
        employeeId: 'e1',
        organizationId: 'org1',
        participationType: 'executor',
        timestamp: new Date(),
      }),
    ).rejects.toThrow('Failed to record participation');
  });
});

// ============================================================
// setCoefficient
// ============================================================

describe('setCoefficient', () => {
  beforeEach(() => vi.clearAllMocks());

  it('should reject when participationType is empty', async () => {
    await expect(setCoefficient('', 1.0)).rejects.toThrow('participationType is required');
  });

  it('should reject when coefficient is negative', async () => {
    await expect(setCoefficient('executor', -1)).rejects.toThrow(
      'coefficient must be a non-negative number',
    );
  });

  it('should upsert coefficient config', async () => {
    mockFrom.mockReturnValueOnce(buildChain({ data: null, error: null }));

    await setCoefficient('custom_type', 0.8);

    expect(mockFrom).toHaveBeenCalledWith('coefficient_configs');
  });

  it('should throw on Supabase error', async () => {
    mockFrom.mockReturnValueOnce(buildChain({ data: null, error: { message: 'upsert failed' } }));

    await expect(setCoefficient('executor', 1.0)).rejects.toThrow('Failed to set coefficient');
  });
});

// ============================================================
// getCoefficients
// ============================================================

describe('getCoefficients', () => {
  beforeEach(() => vi.clearAllMocks());

  it('should return mapped coefficient configs', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({
        data: [
          { participation_type: 'executor', coefficient: '1.00' },
          { participation_type: 'reviewer', coefficient: '0.30' },
        ],
        error: null,
      }),
    );

    const result = await getCoefficients();
    expect(result).toEqual([
      { participationType: 'executor', coefficient: 1.0 },
      { participationType: 'reviewer', coefficient: 0.3 },
    ]);
  });

  it('should throw on Supabase error', async () => {
    mockFrom.mockReturnValueOnce(buildChain({ data: null, error: { message: 'db error' } }));

    await expect(getCoefficients()).rejects.toThrow('Failed to get coefficients');
  });
});

// ============================================================
// calculateTotals
// ============================================================

describe('calculateTotals', () => {
  beforeEach(() => vi.clearAllMocks());

  it('should fetch records for period and compute totals', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({
        data: [
          {
            id: '1',
            task_id: 't1',
            employee_id: 'e1',
            organization_id: 'org1',
            participation_type: 'executor',
            coefficient: '1.00',
            recorded_at: '2024-06-01T00:00:00Z',
          },
          {
            id: '2',
            task_id: 't2',
            employee_id: 'e1',
            organization_id: 'org1',
            participation_type: 'reviewer',
            coefficient: '0.30',
            recorded_at: '2024-06-02T00:00:00Z',
          },
        ],
        error: null,
      }),
    );

    const result = await calculateTotals('org1', {
      start: new Date('2024-06-01'),
      end: new Date('2024-06-30'),
    });

    expect(result).toHaveLength(1);
    expect(result[0].employeeId).toBe('e1');
    expect(result[0].totalCoefficient).toBeCloseTo(1.3);
    expect(mockFrom).toHaveBeenCalledWith('participation_records');
  });

  it('should return empty array when no records found', async () => {
    mockFrom.mockReturnValueOnce(buildChain({ data: [], error: null }));

    const result = await calculateTotals('org1', {
      start: new Date('2024-06-01'),
      end: new Date('2024-06-30'),
    });

    expect(result).toEqual([]);
  });

  it('should throw on Supabase error', async () => {
    mockFrom.mockReturnValueOnce(buildChain({ data: null, error: { message: 'query error' } }));

    await expect(
      calculateTotals('org1', {
        start: new Date('2024-06-01'),
        end: new Date('2024-06-30'),
      }),
    ).rejects.toThrow('Failed to fetch participation records');
  });
});

// ============================================================
// getContributionReport
// ============================================================

describe('getContributionReport', () => {
  beforeEach(() => vi.clearAllMocks());

  it('should return a contribution report with period and employees', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({
        data: [
          {
            id: '1',
            task_id: 't1',
            employee_id: 'e1',
            organization_id: 'org1',
            participation_type: 'executor',
            coefficient: '1.00',
            recorded_at: '2024-06-01T00:00:00Z',
          },
        ],
        error: null,
      }),
    );

    const period = { start: new Date('2024-06-01'), end: new Date('2024-06-30') };
    const report = await getContributionReport('org1', period);

    expect(report.orgId).toBe('org1');
    expect(report.period).toEqual(period);
    expect(report.employees).toHaveLength(1);
    expect(report.employees[0].employeeId).toBe('e1');
  });
});

// ============================================================
// recalculate
// ============================================================

describe('recalculate', () => {
  beforeEach(() => vi.clearAllMocks());

  it('should recalculate without error', async () => {
    mockFrom.mockReturnValueOnce(buildChain({ data: [], error: null }));

    await expect(
      recalculate('org1', {
        start: new Date('2024-06-01'),
        end: new Date('2024-06-30'),
      }),
    ).resolves.toBeUndefined();
  });

  it('should propagate errors from calculateTotals', async () => {
    mockFrom.mockReturnValueOnce(buildChain({ data: null, error: { message: 'db error' } }));

    await expect(
      recalculate('org1', {
        start: new Date('2024-06-01'),
        end: new Date('2024-06-30'),
      }),
    ).rejects.toThrow('Failed to fetch participation records');
  });
});
