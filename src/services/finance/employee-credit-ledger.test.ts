// ============================================================
// EmployeeCreditLedger — Unit Tests
// Requirements: 11.3, 11.4, 11.5
// ============================================================

import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockFrom = vi.hoisted(() => vi.fn());

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServer: vi.fn().mockResolvedValue({ from: mockFrom }),
}));

import {
  issueCoins,
  chargeCoins,
  getBalance,
  getTransactionHistory,
  computeBalance,
  canCharge,
} from './employee-credit-ledger';
import type { LedgerEntry } from './employee-credit-ledger';

// ---- Supabase chain builder (mirrors contribution.test.ts pattern) ----

function buildChain(result: { data?: unknown; error?: unknown }): Record<string, unknown> {
  const chain: Record<string, unknown> = {};
  const self = () => chain;
  chain.select = vi.fn().mockImplementation(self);
  chain.insert = vi.fn().mockImplementation(self);
  chain.update = vi.fn().mockImplementation(self);
  chain.eq = vi.fn().mockImplementation(self);
  chain.order = vi.fn().mockImplementation(self);
  chain.single = vi.fn().mockReturnValue(Promise.resolve(result));
  chain.then = (res: (v: unknown) => void, rej?: (e: unknown) => void) =>
    Promise.resolve(result).then(res, rej);
  return chain;
}

// ============================================================
// Pure function tests — computeBalance
// ============================================================

describe('computeBalance', () => {
  it('should return 0 for empty entries', () => {
    expect(computeBalance([])).toBe(0);
  });

  it('should sum issue amounts', () => {
    const entries: LedgerEntry[] = [
      { id: '1', employeeId: 'e1', type: 'issue', amount: 10, reason: 'contribution', timestamp: new Date(), balanceAfter: 10 },
      { id: '2', employeeId: 'e1', type: 'issue', amount: 5, reason: 'bonus', timestamp: new Date(), balanceAfter: 15 },
    ];
    expect(computeBalance(entries)).toBe(15);
  });

  it('should subtract charge amounts from issue amounts', () => {
    const entries: LedgerEntry[] = [
      { id: '1', employeeId: 'e1', type: 'issue', amount: 20, reason: 'contribution', timestamp: new Date(), balanceAfter: 20 },
      { id: '2', employeeId: 'e1', type: 'charge', amount: 8, reason: 'memory_storage', timestamp: new Date(), balanceAfter: 12 },
    ];
    expect(computeBalance(entries)).toBe(12);
  });

  it('should handle multiple issues and charges', () => {
    const entries: LedgerEntry[] = [
      { id: '1', employeeId: 'e1', type: 'issue', amount: 100, reason: 'contribution', timestamp: new Date(), balanceAfter: 100 },
      { id: '2', employeeId: 'e1', type: 'charge', amount: 30, reason: 'service_a', timestamp: new Date(), balanceAfter: 70 },
      { id: '3', employeeId: 'e1', type: 'issue', amount: 50, reason: 'bonus', timestamp: new Date(), balanceAfter: 120 },
      { id: '4', employeeId: 'e1', type: 'charge', amount: 20, reason: 'service_b', timestamp: new Date(), balanceAfter: 100 },
    ];
    expect(computeBalance(entries)).toBe(100);
  });
});

// ============================================================
// Pure function tests — canCharge
// ============================================================

describe('canCharge', () => {
  it('should return true when balance equals amount', () => {
    expect(canCharge(10, 10)).toBe(true);
  });

  it('should return true when balance exceeds amount', () => {
    expect(canCharge(20, 10)).toBe(true);
  });

  it('should return false when balance is less than amount', () => {
    expect(canCharge(5, 10)).toBe(false);
  });

  it('should return false when balance is 0', () => {
    expect(canCharge(0, 1)).toBe(false);
  });

  it('should return true when both are 0', () => {
    expect(canCharge(0, 0)).toBe(true);
  });
});

// ============================================================
// issueCoins
// ============================================================

describe('issueCoins', () => {
  beforeEach(() => vi.clearAllMocks());

  it('should reject when employeeId is empty', async () => {
    await expect(issueCoins('', 10, 'contribution')).rejects.toThrow('employeeId is required');
  });

  it('should reject when amount is 0', async () => {
    await expect(issueCoins('e1', 0, 'contribution')).rejects.toThrow(
      'amount must be a positive number',
    );
  });

  it('should reject when amount is negative', async () => {
    await expect(issueCoins('e1', -5, 'contribution')).rejects.toThrow(
      'amount must be a positive number',
    );
  });

  it('should reject when reason is empty', async () => {
    await expect(issueCoins('e1', 10, '')).rejects.toThrow('reason is required');
  });

  it('should get wallet, insert ledger entry, and update wallet', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({ data: { credit_balance: '50' }, error: null }),
    );
    mockFrom.mockReturnValueOnce(
      buildChain({
        data: {
          id: 'entry-1',
          employee_id: 'e1',
          type: 'issue',
          amount: '10',
          reason: 'contribution',
          balance_after: '60',
          created_at: '2024-06-01T00:00:00Z',
        },
        error: null,
      }),
    );
    mockFrom.mockReturnValueOnce(buildChain({ data: null, error: null }));

    const result = await issueCoins('e1', 10, 'contribution');

    expect(result.id).toBe('entry-1');
    expect(result.employeeId).toBe('e1');
    expect(result.type).toBe('issue');
    expect(result.amount).toBe(10);
    expect(result.balanceAfter).toBe(60);
    expect(mockFrom).toHaveBeenCalledWith('wallets');
    expect(mockFrom).toHaveBeenCalledWith('employee_credit_ledger');
  });

  it('should throw when wallet not found', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({ data: null, error: { message: 'not found' } }),
    );

    await expect(issueCoins('e1', 10, 'contribution')).rejects.toThrow(
      'Failed to get wallet',
    );
  });

  it('should throw when ledger insert fails', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({ data: { credit_balance: '50' }, error: null }),
    );
    mockFrom.mockReturnValueOnce(
      buildChain({ data: null, error: { message: 'insert error' } }),
    );

    await expect(issueCoins('e1', 10, 'contribution')).rejects.toThrow(
      'Failed to issue credit',
    );
  });

  it('should throw when wallet update fails', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({ data: { credit_balance: '50' }, error: null }),
    );
    mockFrom.mockReturnValueOnce(
      buildChain({
        data: {
          id: 'entry-1',
          employee_id: 'e1',
          type: 'issue',
          amount: '10',
          reason: 'contribution',
          balance_after: '60',
          created_at: '2024-06-01T00:00:00Z',
        },
        error: null,
      }),
    );
    mockFrom.mockReturnValueOnce(
      buildChain({ data: null, error: { message: 'update error' } }),
    );

    await expect(issueCoins('e1', 10, 'contribution')).rejects.toThrow(
      'Failed to update wallet balance',
    );
  });
});

// ============================================================
// chargeCoins
// ============================================================

describe('chargeCoins', () => {
  beforeEach(() => vi.clearAllMocks());

  it('should reject when employeeId is empty', async () => {
    await expect(chargeCoins('', 10, 'memory_storage')).rejects.toThrow(
      'employeeId is required',
    );
  });

  it('should reject when amount is 0', async () => {
    await expect(chargeCoins('e1', 0, 'memory_storage')).rejects.toThrow(
      'amount must be a positive number',
    );
  });

  it('should reject when amount is negative', async () => {
    await expect(chargeCoins('e1', -5, 'memory_storage')).rejects.toThrow(
      'amount must be a positive number',
    );
  });

  it('should reject when serviceType is empty', async () => {
    await expect(chargeCoins('e1', 10, '')).rejects.toThrow('serviceType is required');
  });

  it('should return insufficient balance error when balance is too low', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({ data: { credit_balance: '5' }, error: null }),
    );

    const result = await chargeCoins('e1', 10, 'memory_storage');

    expect(result.success).toBe(false);
    expect(result.error).toBe('Insufficient balance');
    expect(result.entryId).toBeUndefined();
  });

  it('should charge credit successfully when balance is sufficient', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({ data: { credit_balance: '50' }, error: null }),
    );
    mockFrom.mockReturnValueOnce(
      buildChain({
        data: {
          id: 'entry-2',
          employee_id: 'e1',
          type: 'charge',
          amount: '10',
          reason: 'memory_storage',
          balance_after: '40',
          created_at: '2024-06-01T00:00:00Z',
        },
        error: null,
      }),
    );
    mockFrom.mockReturnValueOnce(buildChain({ data: null, error: null }));

    const result = await chargeCoins('e1', 10, 'memory_storage');

    expect(result.success).toBe(true);
    expect(result.entryId).toBe('entry-2');
    expect(result.error).toBeUndefined();
    expect(mockFrom).toHaveBeenCalledWith('wallets');
    expect(mockFrom).toHaveBeenCalledWith('employee_credit_ledger');
  });

  it('should throw when wallet not found', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({ data: null, error: { message: 'not found' } }),
    );

    await expect(chargeCoins('e1', 10, 'memory_storage')).rejects.toThrow(
      'Failed to get wallet',
    );
  });

  it('should throw when ledger insert fails', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({ data: { credit_balance: '50' }, error: null }),
    );
    mockFrom.mockReturnValueOnce(
      buildChain({ data: null, error: { message: 'insert error' } }),
    );

    await expect(chargeCoins('e1', 10, 'memory_storage')).rejects.toThrow(
      'Failed to charge credit',
    );
  });

  it('should charge exact balance successfully', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({ data: { credit_balance: '10' }, error: null }),
    );
    mockFrom.mockReturnValueOnce(
      buildChain({
        data: {
          id: 'entry-3',
          employee_id: 'e1',
          type: 'charge',
          amount: '10',
          reason: 'memory_storage',
          balance_after: '0',
          created_at: '2024-06-01T00:00:00Z',
        },
        error: null,
      }),
    );
    mockFrom.mockReturnValueOnce(buildChain({ data: null, error: null }));

    const result = await chargeCoins('e1', 10, 'memory_storage');

    expect(result.success).toBe(true);
    expect(result.entryId).toBe('entry-3');
  });
});

// ============================================================
// getBalance
// ============================================================

describe('getBalance', () => {
  beforeEach(() => vi.clearAllMocks());

  it('should reject when employeeId is empty', async () => {
    await expect(getBalance('')).rejects.toThrow('employeeId is required');
  });

  it('should return the credit balance', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({ data: { credit_balance: '42.5' }, error: null }),
    );

    const balance = await getBalance('e1');
    expect(balance).toBe(42.5);
    expect(mockFrom).toHaveBeenCalledWith('wallets');
  });

  it('should throw when wallet not found', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({ data: null, error: { message: 'not found' } }),
    );

    await expect(getBalance('e1')).rejects.toThrow('Failed to get balance');
  });
});

// ============================================================
// getTransactionHistory
// ============================================================

describe('getTransactionHistory', () => {
  beforeEach(() => vi.clearAllMocks());

  it('should reject when employeeId is empty', async () => {
    await expect(getTransactionHistory('')).rejects.toThrow('employeeId is required');
  });

  it('should return mapped ledger entries', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({
        data: [
          {
            id: 'entry-1',
            employee_id: 'e1',
            type: 'issue',
            amount: '20',
            reason: 'contribution',
            balance_after: '20',
            created_at: '2024-06-01T00:00:00Z',
          },
          {
            id: 'entry-2',
            employee_id: 'e1',
            type: 'charge',
            amount: '5',
            reason: 'memory_storage',
            balance_after: '15',
            created_at: '2024-06-02T00:00:00Z',
          },
        ],
        error: null,
      }),
    );

    const history = await getTransactionHistory('e1');

    expect(history).toHaveLength(2);
    expect(history[0].id).toBe('entry-1');
    expect(history[0].type).toBe('issue');
    expect(history[0].amount).toBe(20);
    expect(history[0].balanceAfter).toBe(20);
    expect(history[1].id).toBe('entry-2');
    expect(history[1].type).toBe('charge');
    expect(history[1].amount).toBe(5);
    expect(history[1].balanceAfter).toBe(15);
    expect(mockFrom).toHaveBeenCalledWith('employee_credit_ledger');
  });

  it('should return empty array when no entries', async () => {
    mockFrom.mockReturnValueOnce(buildChain({ data: [], error: null }));

    const history = await getTransactionHistory('e1');
    expect(history).toEqual([]);
  });

  it('should throw on Supabase error', async () => {
    mockFrom.mockReturnValueOnce(
      buildChain({ data: null, error: { message: 'db error' } }),
    );

    await expect(getTransactionHistory('e1')).rejects.toThrow(
      'Failed to get transaction history',
    );
  });
});
