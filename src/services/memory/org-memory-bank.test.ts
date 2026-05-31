// ============================================================
// Organization Memory Lane Bank — Unit Tests
// ============================================================

import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockFrom = vi.hoisted(() => vi.fn());
const mockStorageFrom = vi.hoisted(() => vi.fn());

vi.mock('@/lib/supabase/workflow-db-context', () => ({
  getWorkflowDbClientOrServer: vi.fn().mockResolvedValue({
    from: mockFrom,
    storage: { from: mockStorageFrom },
  }),
}));

vi.stubGlobal('crypto', { randomUUID: () => 'test-org-memory-package-id' });

import {
  storeOrgMemory,
  restoreOrgMemory,
  getStoredOrgPackages,
  getOrgOperationLog,
  buildOrgMemoryStoragePath,
} from './org-memory-bank';

import { computeChecksumJson } from './memory-bank';
import type { OrgMemoryContents } from './org-memory-bank';

function buildChain(result: { data?: unknown; error?: unknown }): Record<string, unknown> {
  const chain: Record<string, unknown> = {};
  const self = () => chain;

  chain.select = vi.fn().mockImplementation(self);
  chain.insert = vi.fn().mockImplementation(self);
  chain.update = vi.fn().mockImplementation(self);
  chain.eq = vi.fn().mockImplementation(self);
  chain.in = vi.fn().mockImplementation(self);
  chain.single = vi.fn().mockReturnValue(Promise.resolve(result));
  chain.then = (res: (v: unknown) => void, rej?: (e: unknown) => void) =>
    Promise.resolve(result).then(res, rej);

  return chain;
}

describe('buildOrgMemoryStoragePath', () => {
  it('should build correct path', () => {
    expect(buildOrgMemoryStoragePath('org-1', 'lane-A', 'pkg-1')).toBe(
      'org-memory/org-1/lane-A/pkg-1.json',
    );
  });
});

describe('storeOrgMemory', () => {
  beforeEach(() => vi.clearAllMocks());

  it('should throw when operatorEmployeeId is empty', async () => {
    await expect(storeOrgMemory('', 'org-1', 'lane-A')).rejects.toThrow(
      'operatorEmployeeId is required',
    );
  });

  it('should return insufficient balance when wallet is too low', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({ data: { credit_balance: '0.4' }, error: null }),
    );

    const result = await storeOrgMemory('op-1', 'org-1', 'lane-A');

    expect(result.success).toBe(false);
    expect(result.error).toContain('Insufficient credit');
    expect(mockFrom).toHaveBeenCalledWith('wallets');
  });

  it('should store org memory successfully (happy path)', async () => {
    const orgId = 'org-1';
    const laneKey = 'workflow-1';
    const operatorEmployeeId = 'emp-op';
    const employeeA = { id: 'emp-a', capability_tags: ['write'] };
    const employeeB = { id: 'emp-b', capability_tags: ['design'] };

    const deliveries = [
      { payload: { delivery: 'd1' } },
      { payload: { delivery: 'd2' } },
    ];

    const requestingAgreements = [
      {
        id: 'ag-1',
        requesting_org_id: orgId,
        lending_org_id: 'org-2',
        status: 'completed',
      },
    ];

    // 1) wallets select
    mockFrom.mockReturnValueOnce(
      buildChain({ data: { credit_balance: '5' }, error: null }),
    );
    // 2) operator validate
    mockFrom.mockReturnValueOnce(
      buildChain({ data: { organization_id: orgId }, error: null }),
    );
    // 3) org employees
    mockFrom.mockReturnValueOnce(
      buildChain({ data: [employeeA, employeeB], error: null }),
    );
    // 4) task_messages deliveries (lane partition via task_id)
    mockFrom.mockReturnValueOnce(buildChain({ data: deliveries, error: null }));
    // 5) collaboration agreements requesting
    mockFrom.mockReturnValueOnce(
      buildChain({ data: requestingAgreements, error: null }),
    );
    // 6) collaboration agreements lending
    mockFrom.mockReturnValueOnce(buildChain({ data: [], error: null }));
    // 7) org_memory_packages insert
    mockFrom.mockReturnValueOnce(buildChain({ data: null, error: null }));
    // 8) employee_credit_ledger insert
    mockFrom.mockReturnValueOnce(buildChain({ data: null, error: null }));
    // 9) wallets update
    mockFrom.mockReturnValueOnce(buildChain({ data: null, error: null }));
    // 10) org_memory_operations insert
    mockFrom.mockReturnValueOnce(buildChain({ data: null, error: null }));

    mockStorageFrom.mockReturnValueOnce({
      upload: vi.fn().mockResolvedValue({ error: null }),
      download: vi.fn(),
    });

    const result = await storeOrgMemory(operatorEmployeeId, orgId, laneKey);

    expect(result.success).toBe(true);
    expect(result.packageId).toBe('test-org-memory-package-id');
    expect(result.creditCharged).toBe(1);
    expect(mockStorageFrom).toHaveBeenCalledWith('memory-packages');
    expect(mockFrom).toHaveBeenCalledWith('org_memory_packages');
    expect(mockFrom).toHaveBeenCalledWith('org_memory_operations');
  });
});

describe('restoreOrgMemory', () => {
  beforeEach(() => vi.clearAllMocks());

  it('should return insufficient balance when wallet is too low', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({ data: { credit_balance: '0.2' }, error: null }),
    );

    const result = await restoreOrgMemory('op-1', 'org-1', 'lane-A', 'pkg-1');
    expect(result.success).toBe(false);
    expect(result.error).toContain('Insufficient credit');
  });

  it('should restore org memory successfully (happy path)', async () => {
    const orgId = 'org-1';
    const laneKey = 'workflow-1';
    const operatorEmployeeId = 'emp-op';
    const packageId = 'pkg-1';

    const contents: OrgMemoryContents = {
      pastWorks: ['work-1'],
      collaborationRecords: [
        { partnerOrgId: 'org-2', agreementId: 'ag-1', status: 'completed' },
      ],
      capabilityStatements: ['write'],
    };
    const checksum = computeChecksumJson(contents);

    // 1) wallets select
    mockFrom.mockReturnValueOnce(
      buildChain({ data: { credit_balance: '5' }, error: null }),
    );
    // 2) org_memory_packages select
    mockFrom.mockReturnValueOnce(
      buildChain({
        data: {
          storage_path: 'org-memory/org-1/workflow-1/pkg-1.json',
          checksum,
        },
        error: null,
      }),
    );
    // 3) employee_credit_ledger insert
    mockFrom.mockReturnValueOnce(buildChain({ data: null, error: null }));
    // 4) wallets update
    mockFrom.mockReturnValueOnce(buildChain({ data: null, error: null }));
    // 5) org_memory_operations insert
    mockFrom.mockReturnValueOnce(buildChain({ data: null, error: null }));

    mockStorageFrom.mockReturnValueOnce({
      download: vi.fn().mockResolvedValue({
        data: { text: () => Promise.resolve(JSON.stringify(contents)) },
        error: null,
      }),
      upload: vi.fn(),
    });

    const result = await restoreOrgMemory(
      operatorEmployeeId,
      orgId,
      laneKey,
      packageId,
    );

    expect(result.success).toBe(true);
    expect(result.contents).toEqual(contents);
    expect(mockStorageFrom).toHaveBeenCalledWith('memory-packages');
  });
});

describe('getStoredOrgPackages / getOrgOperationLog', () => {
  beforeEach(() => vi.clearAllMocks());

  it('should fetch stored packages and operation logs', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({ data: [], error: null }),
    );
    mockFrom.mockReturnValueOnce(
      buildChain({ data: [], error: null }),
    );

    const packages = await getStoredOrgPackages('org-1', 'lane-A');
    expect(packages).toEqual([]);

    const logs = await getOrgOperationLog('org-1', 'lane-A');
    expect(logs).toEqual([]);
  });
});

