// ============================================================
// Unified Audit Log Service — Unit Tests
// Requirements: 2.6, 3.8, 6.7, 8.6, 11.7, 12.6
// ============================================================

import { describe, it, expect, vi, beforeEach } from 'vitest';

// ---- Mock createSupabaseServer ----

const mockFrom = vi.hoisted(() => vi.fn());

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServer: vi.fn().mockResolvedValue({ from: mockFrom }),
}));

import {
  buildAuditEntry,
  filterMatchesEntry,
  recordAudit,
  queryAuditLog,
  getAuditTrail,
} from './audit-log';
import type { AuditEntry, AuditLogFilter } from './audit-log';

// ---- Supabase chain builder ----

function buildChain(result: { data?: unknown; error?: unknown }): Record<string, unknown> {
  const chain: Record<string, unknown> = {};
  const self = () => chain;
  chain.select = vi.fn().mockImplementation(self);
  chain.insert = vi.fn().mockImplementation(self);
  chain.eq = vi.fn().mockImplementation(self);
  chain.gte = vi.fn().mockImplementation(self);
  chain.lte = vi.fn().mockImplementation(self);
  chain.order = vi.fn().mockImplementation(self);
  chain.single = vi.fn().mockReturnValue(Promise.resolve(result));
  chain.then = (res: (v: unknown) => void, rej?: (e: unknown) => void) =>
    Promise.resolve(result).then(res, rej);
  return chain;
}

// ============================================================
// Pure function tests: buildAuditEntry
// ============================================================

describe('buildAuditEntry', () => {
  it('should construct an audit entry with all fields', () => {
    const entry = buildAuditEntry(
      'task_message',
      'send_assignment',
      'actor-1',
      'entity-1',
      'task_message',
      { key: 'value' },
    );

    expect(entry.category).toBe('task_message');
    expect(entry.action).toBe('send_assignment');
    expect(entry.actorId).toBe('actor-1');
    expect(entry.entityId).toBe('entity-1');
    expect(entry.entityType).toBe('task_message');
    expect(entry.details).toEqual({ key: 'value' });
    expect(entry.timestamp).toBeInstanceOf(Date);
  });

  it('should throw when category is empty', () => {
    expect(() =>
      buildAuditEntry(
        '' as unknown as Parameters<typeof buildAuditEntry>[0],
        'action',
        'actor',
        'entity',
        'type',
        {},
      ),
    ).toThrow('category is required');
  });

  it('should throw when action is empty', () => {
    expect(() =>
      buildAuditEntry('workflow', '', 'actor', 'entity', 'type', {}),
    ).toThrow('action is required');
  });

  it('should throw when actorId is empty', () => {
    expect(() =>
      buildAuditEntry('workflow', 'action', '', 'entity', 'type', {}),
    ).toThrow('actorId is required');
  });

  it('should throw when entityId is empty', () => {
    expect(() =>
      buildAuditEntry('workflow', 'action', 'actor', '', 'type', {}),
    ).toThrow('entityId is required');
  });

  it('should accept all valid audit categories', () => {
    const categories = [
      'task_message',
      'recruitment',
      'workflow',
      'cross_org_collaboration',
      'memory_bank',
      'autonomous_recruitment',
    ] as const;

    for (const cat of categories) {
      const entry = buildAuditEntry(cat, 'action', 'actor', 'entity', 'type', {});
      expect(entry.category).toBe(cat);
    }
  });
});

// ============================================================
// Pure function tests: filterMatchesEntry
// ============================================================

describe('filterMatchesEntry', () => {
  const baseEntry: AuditEntry = {
    id: 'entry-1',
    category: 'workflow',
    action: 'advance',
    actorId: 'actor-1',
    entityId: 'entity-1',
    entityType: 'workflow',
    details: {},
    timestamp: new Date('2024-06-15T12:00:00Z'),
  };

  it('should match when filter is empty', () => {
    expect(filterMatchesEntry({}, baseEntry)).toBe(true);
  });

  it('should match when category matches', () => {
    expect(filterMatchesEntry({ category: 'workflow' }, baseEntry)).toBe(true);
  });

  it('should not match when category differs', () => {
    expect(filterMatchesEntry({ category: 'recruitment' }, baseEntry)).toBe(false);
  });

  it('should match when actorId matches', () => {
    expect(filterMatchesEntry({ actorId: 'actor-1' }, baseEntry)).toBe(true);
  });

  it('should not match when actorId differs', () => {
    expect(filterMatchesEntry({ actorId: 'actor-2' }, baseEntry)).toBe(false);
  });

  it('should match when entityId matches', () => {
    expect(filterMatchesEntry({ entityId: 'entity-1' }, baseEntry)).toBe(true);
  });

  it('should not match when entityId differs', () => {
    expect(filterMatchesEntry({ entityId: 'entity-2' }, baseEntry)).toBe(false);
  });

  it('should match when entityType matches', () => {
    expect(filterMatchesEntry({ entityType: 'workflow' }, baseEntry)).toBe(true);
  });

  it('should not match when entityType differs', () => {
    expect(filterMatchesEntry({ entityType: 'task' }, baseEntry)).toBe(false);
  });

  it('should match when timestamp is within date range', () => {
    const filter: AuditLogFilter = {
      startDate: new Date('2024-06-01T00:00:00Z'),
      endDate: new Date('2024-06-30T23:59:59Z'),
    };
    expect(filterMatchesEntry(filter, baseEntry)).toBe(true);
  });

  it('should not match when timestamp is before startDate', () => {
    const filter: AuditLogFilter = {
      startDate: new Date('2024-07-01T00:00:00Z'),
    };
    expect(filterMatchesEntry(filter, baseEntry)).toBe(false);
  });

  it('should not match when timestamp is after endDate', () => {
    const filter: AuditLogFilter = {
      endDate: new Date('2024-06-01T00:00:00Z'),
    };
    expect(filterMatchesEntry(filter, baseEntry)).toBe(false);
  });

  it('should match when all filter fields match', () => {
    const filter: AuditLogFilter = {
      category: 'workflow',
      actorId: 'actor-1',
      entityId: 'entity-1',
      entityType: 'workflow',
      startDate: new Date('2024-06-01T00:00:00Z'),
      endDate: new Date('2024-06-30T23:59:59Z'),
    };
    expect(filterMatchesEntry(filter, baseEntry)).toBe(true);
  });
});

// ============================================================
// recordAudit
// ============================================================

describe('recordAudit', () => {
  beforeEach(() => vi.clearAllMocks());

  it('should record an audit entry and return the mapped result', async () => {
    const row = {
      id: 'audit-1',
      category: 'task_message',
      action: 'send_assignment',
      actor_id: 'actor-1',
      entity_id: 'entity-1',
      entity_type: 'task_message',
      details: { taskId: 't1' },
      created_at: '2024-06-15T12:00:00Z',
    };
    mockFrom.mockReturnValueOnce(buildChain({ data: row, error: null }));

    const result = await recordAudit(
      'task_message',
      'send_assignment',
      'actor-1',
      'entity-1',
      'task_message',
      { taskId: 't1' },
    );

    expect(result.id).toBe('audit-1');
    expect(result.category).toBe('task_message');
    expect(result.actorId).toBe('actor-1');
    expect(result.entityId).toBe('entity-1');
    expect(result.timestamp).toEqual(new Date('2024-06-15T12:00:00Z'));
    expect(mockFrom).toHaveBeenCalledWith('audit_logs');
  });

  it('should throw on validation error (empty action)', async () => {
    await expect(
      recordAudit('workflow', '', 'actor', 'entity', 'type', {}),
    ).rejects.toThrow('action is required');
  });

  it('should throw on Supabase error', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({ data: null, error: { message: 'insert failed' } }),
    );

    await expect(
      recordAudit('workflow', 'advance', 'actor-1', 'entity-1', 'workflow', {}),
    ).rejects.toThrow('Failed to record audit entry: insert failed');
  });

  it('should throw when data is null without error', async () => {
    mockFrom.mockReturnValueOnce(buildChain({ data: null, error: null }));

    await expect(
      recordAudit('recruitment', 'apply', 'actor-1', 'entity-1', 'application', {}),
    ).rejects.toThrow('Failed to record audit entry');
  });
});

// ============================================================
// queryAuditLog
// ============================================================

describe('queryAuditLog', () => {
  beforeEach(() => vi.clearAllMocks());

  it('should return mapped entries with empty filter', async () => {
    const rows = [
      {
        id: 'a1',
        category: 'workflow',
        action: 'advance',
        actor_id: 'actor-1',
        entity_id: 'e1',
        entity_type: 'workflow',
        details: {},
        created_at: '2024-06-15T12:00:00Z',
      },
    ];
    mockFrom.mockReturnValueOnce(buildChain({ data: rows, error: null }));

    const result = await queryAuditLog({});

    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('a1');
    expect(result[0].actorId).toBe('actor-1');
  });

  it('should apply category filter', async () => {
    const chain = buildChain({ data: [], error: null });
    mockFrom.mockReturnValueOnce(chain);

    await queryAuditLog({ category: 'recruitment' });

    expect(chain.eq).toHaveBeenCalledWith('category', 'recruitment');
  });

  it('should apply actorId filter', async () => {
    const chain = buildChain({ data: [], error: null });
    mockFrom.mockReturnValueOnce(chain);

    await queryAuditLog({ actorId: 'actor-1' });

    expect(chain.eq).toHaveBeenCalledWith('actor_id', 'actor-1');
  });

  it('should apply date range filters', async () => {
    const chain = buildChain({ data: [], error: null });
    mockFrom.mockReturnValueOnce(chain);

    const startDate = new Date('2024-01-01T00:00:00Z');
    const endDate = new Date('2024-12-31T23:59:59Z');

    await queryAuditLog({ startDate, endDate });

    expect(chain.gte).toHaveBeenCalledWith('created_at', startDate.toISOString());
    expect(chain.lte).toHaveBeenCalledWith('created_at', endDate.toISOString());
  });

  it('should throw on Supabase error', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({ data: null, error: { message: 'query failed' } }),
    );

    await expect(queryAuditLog({})).rejects.toThrow('Failed to query audit log: query failed');
  });
});

// ============================================================
// getAuditTrail
// ============================================================

describe('getAuditTrail', () => {
  beforeEach(() => vi.clearAllMocks());

  it('should throw when entityId is empty', async () => {
    await expect(getAuditTrail('')).rejects.toThrow('entityId is required');
  });

  it('should return all entries for a given entity', async () => {
    const rows = [
      {
        id: 'a1',
        category: 'memory_bank',
        action: 'store',
        actor_id: 'emp-1',
        entity_id: 'pkg-1',
        entity_type: 'memory_package',
        details: { cost: 1 },
        created_at: '2024-06-15T10:00:00Z',
      },
      {
        id: 'a2',
        category: 'memory_bank',
        action: 'restore',
        actor_id: 'emp-1',
        entity_id: 'pkg-1',
        entity_type: 'memory_package',
        details: { cost: 0.5 },
        created_at: '2024-06-15T14:00:00Z',
      },
    ];
    mockFrom.mockReturnValueOnce(buildChain({ data: rows, error: null }));

    const result = await getAuditTrail('pkg-1');

    expect(result).toHaveLength(2);
    expect(result[0].action).toBe('store');
    expect(result[1].action).toBe('restore');
    expect(result[0].details).toEqual({ cost: 1 });
  });

  it('should throw on Supabase error', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({ data: null, error: { message: 'trail failed' } }),
    );

    await expect(getAuditTrail('entity-1')).rejects.toThrow(
      'Failed to get audit trail: trail failed',
    );
  });
});
