// ============================================================
// MemoryBankService — Unit Tests
// Requirements: 11.1, 11.2, 11.3, 11.6, 11.7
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

// Mock crypto.randomUUID
vi.stubGlobal('crypto', { randomUUID: () => 'test-package-id' });

import {
  storeMemory,
  restoreMemory,
  getStoredPackages,
  getOperationLog,
  computeChecksum,
  computeChecksumJson,
  verifyChecksum,
  verifyChecksumJson,
  buildStoragePath,
} from './memory-bank';
import type { MemoryContents } from './memory-bank';

// ---- Supabase chain builder ----

function buildChain(result: { data?: unknown; error?: unknown }): Record<string, unknown> {
  const chain: Record<string, unknown> = {};
  const self = () => chain;
  chain.select = vi.fn().mockImplementation(self);
  chain.insert = vi.fn().mockImplementation(self);
  chain.update = vi.fn().mockImplementation(self);
  chain.eq = vi.fn().mockImplementation(self);
  chain.single = vi.fn().mockReturnValue(Promise.resolve(result));
  chain.then = (res: (v: unknown) => void, rej?: (e: unknown) => void) =>
    Promise.resolve(result).then(res, rej);
  return chain;
}

// ============================================================
// Pure function tests — computeChecksum
// ============================================================

describe('computeChecksum', () => {
  it('should return a hex string', () => {
    const contents: MemoryContents = {
      pastWorks: ['work1'],
      collaborationRecords: [],
      capabilityStatements: ['can write'],
    };
    const checksum = computeChecksum(contents);
    expect(checksum).toMatch(/^[0-9a-f]{8}$/);
  });

  it('should return the same checksum for identical contents', () => {
    const contents: MemoryContents = {
      pastWorks: ['a', 'b'],
      collaborationRecords: [{ partnerId: 'p1', taskId: 't1', outcome: 'done' }],
      capabilityStatements: ['skill1'],
    };
    expect(computeChecksum(contents)).toBe(computeChecksum(contents));
  });

  it('should return different checksums for different contents', () => {
    const a: MemoryContents = {
      pastWorks: ['work1'],
      collaborationRecords: [],
      capabilityStatements: [],
    };
    const b: MemoryContents = {
      pastWorks: ['work2'],
      collaborationRecords: [],
      capabilityStatements: [],
    };
    expect(computeChecksum(a)).not.toBe(computeChecksum(b));
  });

  it('should handle empty contents', () => {
    const contents: MemoryContents = {
      pastWorks: [],
      collaborationRecords: [],
      capabilityStatements: [],
    };
    const checksum = computeChecksum(contents);
    expect(checksum).toMatch(/^[0-9a-f]{8}$/);
  });
});

// ============================================================
// Pure function tests — verifyChecksum
// ============================================================

describe('verifyChecksum', () => {
  it('should return true for matching checksum', () => {
    const contents: MemoryContents = {
      pastWorks: ['work1'],
      collaborationRecords: [],
      capabilityStatements: ['skill'],
    };
    const checksum = computeChecksum(contents);
    expect(verifyChecksum(contents, checksum)).toBe(true);
  });

  it('should return false for non-matching checksum', () => {
    const contents: MemoryContents = {
      pastWorks: ['work1'],
      collaborationRecords: [],
      capabilityStatements: [],
    };
    expect(verifyChecksum(contents, 'deadbeef')).toBe(false);
  });
});

describe('computeChecksumJson', () => {
  it('matches computeChecksum for MemoryContents-shaped payloads', () => {
    const contents: MemoryContents = {
      pastWorks: ['a'],
      collaborationRecords: [],
      capabilityStatements: [],
    };
    expect(computeChecksumJson(contents)).toBe(computeChecksum(contents));
  });

  it('supports org memory shapes with different collaboration fields', () => {
    const orgPayload = {
      pastWorks: ['w'],
      collaborationRecords: [{ partnerOrgId: 'o2', agreementId: 'a1', status: 'x' }],
      capabilityStatements: ['s'],
    };
    const checksum = computeChecksumJson(orgPayload);
    expect(checksum).toMatch(/^[0-9a-f]{8}$/);
    expect(verifyChecksumJson(orgPayload, checksum)).toBe(true);
  });
});

// ============================================================
// Pure function tests — buildStoragePath
// ============================================================

describe('buildStoragePath', () => {
  it('should build correct path', () => {
    expect(buildStoragePath('emp-1', 'pkg-1')).toBe('memory-packages/emp-1/pkg-1.json');
  });
});

// ============================================================
// storeMemory
// ============================================================

describe('storeMemory', () => {
  beforeEach(() => vi.clearAllMocks());

  it('should reject when employeeId is empty', async () => {
    await expect(storeMemory('')).rejects.toThrow('employeeId is required');
  });

  it('should return insufficient balance error when balance is too low', async () => {
    // wallets select
    mockFrom.mockReturnValueOnce(
      buildChain({ data: { credit_balance: '0.5' }, error: null }),
    );

    const result = await storeMemory('e1');

    expect(result.success).toBe(false);
    expect(result.error).toContain('Insufficient credit');
    expect(result.error).toContain('Required: 1');
    expect(result.error).toContain('Available: 0.5');
  });

  it('should store memory successfully with sufficient balance', async () => {
    // 1. wallets select (balance check)
    mockFrom.mockReturnValueOnce(
      buildChain({ data: { credit_balance: '5' }, error: null }),
    );
    // 2. ai_employees select (capability_tags)
    mockFrom.mockReturnValueOnce(
      buildChain({ data: { capability_tags: ['writing', 'editing'] }, error: null }),
    );
    // 3. task_messages select (deliveries)
    mockFrom.mockReturnValueOnce(
      buildChain({ data: [{ payload: { content: 'article1' } }], error: null }),
    );
    // 4. collaboration_agreements select
    mockFrom.mockReturnValueOnce(
      buildChain({
        data: [{ id: 'collab-1', requesting_org_id: 'org-2', status: 'completed' }],
        error: null,
      }),
    );
    // 5. storage upload
    mockStorageFrom.mockReturnValueOnce({
      upload: vi.fn().mockResolvedValue({ error: null }),
    });
    // 6. memory_packages insert
    mockFrom.mockReturnValueOnce(buildChain({ data: null, error: null }));
    // 7. employee_credit_ledger insert (charge)
    mockFrom.mockReturnValueOnce(buildChain({ data: null, error: null }));
    // 8. wallets update
    mockFrom.mockReturnValueOnce(buildChain({ data: null, error: null }));
    // 9. memory_operations insert
    mockFrom.mockReturnValueOnce(buildChain({ data: null, error: null }));

    const result = await storeMemory('e1');

    expect(result.success).toBe(true);
    expect(result.packageId).toBe('test-package-id');
    expect(result.creditCharged).toBe(1);
    expect(mockFrom).toHaveBeenCalledWith('wallets');
    expect(mockFrom).toHaveBeenCalledWith('ai_employees');
    expect(mockFrom).toHaveBeenCalledWith('task_messages');
    expect(mockFrom).toHaveBeenCalledWith('collaboration_agreements');
    expect(mockFrom).toHaveBeenCalledWith('memory_packages');
    expect(mockFrom).toHaveBeenCalledWith('employee_credit_ledger');
    expect(mockFrom).toHaveBeenCalledWith('memory_operations');
    expect(mockStorageFrom).toHaveBeenCalledWith('memory-packages');
  });

  it('should throw when wallet not found', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({ data: null, error: { message: 'not found' } }),
    );

    await expect(storeMemory('e1')).rejects.toThrow('Failed to get wallet');
  });

  it('should throw when employee not found', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({ data: { credit_balance: '5' }, error: null }),
    );
    mockFrom.mockReturnValueOnce(
      buildChain({ data: null, error: { message: 'not found' } }),
    );

    await expect(storeMemory('e1')).rejects.toThrow('Failed to get employee');
  });

  it('should throw when storage upload fails', async () => {
    // wallet
    mockFrom.mockReturnValueOnce(
      buildChain({ data: { credit_balance: '5' }, error: null }),
    );
    // employee
    mockFrom.mockReturnValueOnce(
      buildChain({ data: { capability_tags: [] }, error: null }),
    );
    // deliveries
    mockFrom.mockReturnValueOnce(buildChain({ data: [], error: null }));
    // collabs
    mockFrom.mockReturnValueOnce(buildChain({ data: [], error: null }));
    // storage upload fails
    mockStorageFrom.mockReturnValueOnce({
      upload: vi.fn().mockResolvedValue({ error: { message: 'upload failed' } }),
    });

    await expect(storeMemory('e1')).rejects.toThrow('Failed to upload memory package');
  });

  it('should throw when memory package insert fails', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({ data: { credit_balance: '5' }, error: null }),
    );
    mockFrom.mockReturnValueOnce(
      buildChain({ data: { capability_tags: [] }, error: null }),
    );
    mockFrom.mockReturnValueOnce(buildChain({ data: [], error: null }));
    mockFrom.mockReturnValueOnce(buildChain({ data: [], error: null }));
    mockStorageFrom.mockReturnValueOnce({
      upload: vi.fn().mockResolvedValue({ error: null }),
    });
    mockFrom.mockReturnValueOnce(
      buildChain({ data: null, error: { message: 'insert error' } }),
    );

    await expect(storeMemory('e1')).rejects.toThrow('Failed to insert memory package record');
  });
});

// ============================================================
// restoreMemory
// ============================================================

describe('restoreMemory', () => {
  beforeEach(() => vi.clearAllMocks());

  it('should reject when employeeId is empty', async () => {
    await expect(restoreMemory('', 'pkg-1')).rejects.toThrow('employeeId is required');
  });

  it('should reject when packageId is empty', async () => {
    await expect(restoreMemory('e1', '')).rejects.toThrow('packageId is required');
  });

  it('should return insufficient balance error when balance is too low', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({ data: { credit_balance: '0.2' }, error: null }),
    );

    const result = await restoreMemory('e1', 'pkg-1');

    expect(result.success).toBe(false);
    expect(result.error).toContain('Insufficient credit');
    expect(result.error).toContain('Required: 0.5');
    expect(result.error).toContain('Available: 0.2');
  });

  it('should restore memory successfully', async () => {
    const contents: MemoryContents = {
      pastWorks: ['work1'],
      collaborationRecords: [],
      capabilityStatements: ['skill1'],
    };
    const checksum = computeChecksum(contents);

    // 1. wallets select
    mockFrom.mockReturnValueOnce(
      buildChain({ data: { credit_balance: '5' }, error: null }),
    );
    // 2. memory_packages select
    mockFrom.mockReturnValueOnce(
      buildChain({
        data: {
          id: 'pkg-1',
          employee_id: 'e1',
          contents,
          checksum,
          storage_path: 'memory-packages/e1/pkg-1.json',
          stored_at: '2024-06-01T00:00:00Z',
        },
        error: null,
      }),
    );
    // 3. storage download
    const blob = new Blob([JSON.stringify(contents)], { type: 'application/json' });
    mockStorageFrom.mockReturnValueOnce({
      download: vi.fn().mockResolvedValue({ data: blob, error: null }),
    });
    // 4. employee_credit_ledger insert
    mockFrom.mockReturnValueOnce(buildChain({ data: null, error: null }));
    // 5. wallets update
    mockFrom.mockReturnValueOnce(buildChain({ data: null, error: null }));
    // 6. memory_operations insert
    mockFrom.mockReturnValueOnce(buildChain({ data: null, error: null }));

    const result = await restoreMemory('e1', 'pkg-1');

    expect(result.success).toBe(true);
    expect(result.contents).toEqual(contents);
    expect(mockFrom).toHaveBeenCalledWith('wallets');
    expect(mockFrom).toHaveBeenCalledWith('memory_packages');
    expect(mockFrom).toHaveBeenCalledWith('employee_credit_ledger');
    expect(mockFrom).toHaveBeenCalledWith('memory_operations');
    expect(mockStorageFrom).toHaveBeenCalledWith('memory-packages');
  });

  it('should throw when package not found', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({ data: { credit_balance: '5' }, error: null }),
    );
    mockFrom.mockReturnValueOnce(
      buildChain({ data: null, error: { message: 'not found' } }),
    );

    await expect(restoreMemory('e1', 'pkg-1')).rejects.toThrow(
      'Failed to find memory package',
    );
  });

  it('should throw when download fails', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({ data: { credit_balance: '5' }, error: null }),
    );
    mockFrom.mockReturnValueOnce(
      buildChain({
        data: {
          id: 'pkg-1',
          employee_id: 'e1',
          contents: {},
          checksum: 'abc',
          storage_path: 'path',
          stored_at: '2024-06-01T00:00:00Z',
        },
        error: null,
      }),
    );
    mockStorageFrom.mockReturnValueOnce({
      download: vi.fn().mockResolvedValue({ data: null, error: { message: 'download failed' } }),
    });

    await expect(restoreMemory('e1', 'pkg-1')).rejects.toThrow(
      'Failed to download memory package',
    );
  });

  it('should throw when checksum verification fails', async () => {
    const contents: MemoryContents = {
      pastWorks: ['work1'],
      collaborationRecords: [],
      capabilityStatements: [],
    };

    mockFrom.mockReturnValueOnce(
      buildChain({ data: { credit_balance: '5' }, error: null }),
    );
    mockFrom.mockReturnValueOnce(
      buildChain({
        data: {
          id: 'pkg-1',
          employee_id: 'e1',
          contents,
          checksum: 'wrongchecksum',
          storage_path: 'path',
          stored_at: '2024-06-01T00:00:00Z',
        },
        error: null,
      }),
    );
    const blob = new Blob([JSON.stringify(contents)], { type: 'application/json' });
    mockStorageFrom.mockReturnValueOnce({
      download: vi.fn().mockResolvedValue({ data: blob, error: null }),
    });

    await expect(restoreMemory('e1', 'pkg-1')).rejects.toThrow(
      'checksum verification failed',
    );
  });
});

// ============================================================
// getStoredPackages
// ============================================================

describe('getStoredPackages', () => {
  beforeEach(() => vi.clearAllMocks());

  it('should reject when employeeId is empty', async () => {
    await expect(getStoredPackages('')).rejects.toThrow('employeeId is required');
  });

  it('should return mapped memory packages', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({
        data: [
          {
            id: 'pkg-1',
            employee_id: 'e1',
            contents: { pastWorks: [], collaborationRecords: [], capabilityStatements: [] },
            checksum: 'abc123',
            stored_at: '2024-06-01T00:00:00Z',
            storage_path: 'memory-packages/e1/pkg-1.json',
          },
        ],
        error: null,
      }),
    );

    const packages = await getStoredPackages('e1');

    expect(packages).toHaveLength(1);
    expect(packages[0].id).toBe('pkg-1');
    expect(packages[0].employeeId).toBe('e1');
    expect(packages[0].storagePath).toBe('memory-packages/e1/pkg-1.json');
    expect(packages[0].checksum).toBe('abc123');
    expect(mockFrom).toHaveBeenCalledWith('memory_packages');
  });

  it('should return empty array when no packages', async () => {
    mockFrom.mockReturnValueOnce(buildChain({ data: [], error: null }));

    const packages = await getStoredPackages('e1');
    expect(packages).toEqual([]);
  });

  it('should throw on Supabase error', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({ data: null, error: { message: 'db error' } }),
    );

    await expect(getStoredPackages('e1')).rejects.toThrow('Failed to get stored packages');
  });
});

// ============================================================
// getOperationLog
// ============================================================

describe('getOperationLog', () => {
  beforeEach(() => vi.clearAllMocks());

  it('should reject when employeeId is empty', async () => {
    await expect(getOperationLog('')).rejects.toThrow('employeeId is required');
  });

  it('should return mapped operation log entries', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({
        data: [
          {
            id: 'op-1',
            employee_id: 'e1',
            operation_type: 'store',
            package_id: 'pkg-1',
            credit_charged: '1',
            created_at: '2024-06-01T00:00:00Z',
          },
          {
            id: 'op-2',
            employee_id: 'e1',
            operation_type: 'restore',
            package_id: 'pkg-1',
            credit_charged: '0.5',
            created_at: '2024-06-02T00:00:00Z',
          },
        ],
        error: null,
      }),
    );

    const log = await getOperationLog('e1');

    expect(log).toHaveLength(2);
    expect(log[0].id).toBe('op-1');
    expect(log[0].operationType).toBe('store');
    expect(log[0].creditCharged).toBe(1);
    expect(log[1].id).toBe('op-2');
    expect(log[1].operationType).toBe('restore');
    expect(log[1].creditCharged).toBe(0.5);
    expect(mockFrom).toHaveBeenCalledWith('memory_operations');
  });

  it('should return empty array when no operations', async () => {
    mockFrom.mockReturnValueOnce(buildChain({ data: [], error: null }));

    const log = await getOperationLog('e1');
    expect(log).toEqual([]);
  });

  it('should throw on Supabase error', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({ data: null, error: { message: 'db error' } }),
    );

    await expect(getOperationLog('e1')).rejects.toThrow('Failed to get operation log');
  });
});
