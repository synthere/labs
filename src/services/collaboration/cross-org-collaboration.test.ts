// ============================================================
// CrossOrgCollaborationService — Unit Tests
// Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6
// ============================================================

import { describe, it, expect, vi, beforeEach } from 'vitest';

// ---- Mock createSupabaseServer ----

const mockFrom = vi.hoisted(() => vi.fn());

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServer: vi.fn().mockResolvedValue({ from: mockFrom }),
}));

import {
  requestSecondment,
  approveSecondment,
  rejectSecondment,
  completeSecondment,
  hasTemporaryAccess,
  getActiveSecondments,
  isSecondmentActive,
  shouldRevokeAccess,
  validateSecondmentInput,
  computeCollaborationShares,
  distributeCollaborationRevenue,
} from './cross-org-collaboration';

import type { CollaborationAgreement } from '@/types/collaboration';

// ---- Supabase chain builder ----

function buildChain(result: { data?: unknown; error?: unknown }): Record<string, unknown> {
  const chain: Record<string, unknown> = {};
  const self = () => chain;
  chain.select = vi.fn().mockImplementation(self);
  chain.insert = vi.fn().mockImplementation(self);
  chain.update = vi.fn().mockImplementation(self);
  chain.eq = vi.fn().mockImplementation(self);
  chain.or = vi.fn().mockImplementation(self);
  chain.single = vi.fn().mockReturnValue(Promise.resolve(result));
  chain.then = (res: (v: unknown) => void, rej?: (e: unknown) => void) =>
    Promise.resolve(result).then(res, rej);
  return chain;
}

function singleChain(data: unknown, error: unknown = null) {
  return buildChain({ data, error });
}

// ---- Test data helpers ----

const now = new Date('2024-06-15T12:00:00Z');
const pastDate = new Date('2024-06-01T00:00:00Z');
const futureDate = new Date('2024-12-31T23:59:59Z');

function makeAgreement(overrides: Partial<CollaborationAgreement> = {}): CollaborationAgreement {
  return {
    id: 'agr-1',
    requestingOrgId: 'org-req',
    lendingOrgId: 'org-lend',
    borrowedEmployeeId: 'emp-1',
    startDate: pastDate,
    endDate: futureDate,
    revenueSharingRatio: { requestingOrg: 60, lendingOrg: 40 },
    status: 'active',
    createdAt: pastDate,
    ...overrides,
  };
}

function makeDbRow(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'agr-1',
    requesting_org_id: 'org-req',
    lending_org_id: 'org-lend',
    borrowed_employee_id: 'emp-1',
    start_date: '2024-06-01T00:00:00Z',
    end_date: '2024-12-31T23:59:59Z',
    revenue_sharing_ratio: { requestingOrg: 60, lendingOrg: 40 },
    status: 'pending',
    created_at: '2024-06-01T00:00:00Z',
    ...overrides,
  };
}

// ============================================================
// Pure function tests
// ============================================================

describe('isSecondmentActive', () => {
  it('should return true for active agreement within date range', () => {
    const agreement = makeAgreement({ status: 'active' });
    expect(isSecondmentActive(agreement, now)).toBe(true);
  });

  it('should return false for pending agreement', () => {
    const agreement = makeAgreement({ status: 'pending' });
    expect(isSecondmentActive(agreement, now)).toBe(false);
  });

  it('should return false for completed agreement', () => {
    const agreement = makeAgreement({ status: 'completed' });
    expect(isSecondmentActive(agreement, now)).toBe(false);
  });

  it('should return false for cancelled agreement', () => {
    const agreement = makeAgreement({ status: 'cancelled' });
    expect(isSecondmentActive(agreement, now)).toBe(false);
  });

  it('should return false when now is before startDate', () => {
    const agreement = makeAgreement({
      startDate: new Date('2025-01-01T00:00:00Z'),
    });
    expect(isSecondmentActive(agreement, now)).toBe(false);
  });

  it('should return false when now is after endDate', () => {
    const agreement = makeAgreement({
      endDate: new Date('2024-01-01T00:00:00Z'),
    });
    expect(isSecondmentActive(agreement, now)).toBe(false);
  });

  it('should return true when endDate is undefined (open-ended)', () => {
    const agreement = makeAgreement({ endDate: undefined });
    expect(isSecondmentActive(agreement, now)).toBe(true);
  });
});

describe('shouldRevokeAccess', () => {
  it('should return true for completed agreement', () => {
    const agreement = makeAgreement({ status: 'completed' });
    expect(shouldRevokeAccess(agreement, now)).toBe(true);
  });

  it('should return true for cancelled agreement', () => {
    const agreement = makeAgreement({ status: 'cancelled' });
    expect(shouldRevokeAccess(agreement, now)).toBe(true);
  });

  it('should return true for active agreement past endDate', () => {
    const agreement = makeAgreement({
      status: 'active',
      endDate: new Date('2024-01-01T00:00:00Z'),
    });
    expect(shouldRevokeAccess(agreement, now)).toBe(true);
  });

  it('should return false for active agreement within date range', () => {
    const agreement = makeAgreement({ status: 'active' });
    expect(shouldRevokeAccess(agreement, now)).toBe(false);
  });

  it('should return false for active agreement with no endDate', () => {
    const agreement = makeAgreement({ status: 'active', endDate: undefined });
    expect(shouldRevokeAccess(agreement, now)).toBe(false);
  });

  it('should return false for pending agreement', () => {
    const agreement = makeAgreement({ status: 'pending' });
    expect(shouldRevokeAccess(agreement, now)).toBe(false);
  });
});

// ============================================================
// validateSecondmentInput
// ============================================================

describe('validateSecondmentInput', () => {
  const validInput = {
    requestingOrgId: 'org-req',
    lendingOrgId: 'org-lend',
    borrowedEmployeeId: 'emp-1',
    startDate: pastDate,
    revenueSharingRatio: { requestingOrg: 60, lendingOrg: 40 },
  };

  it('should return no errors for valid input', () => {
    expect(validateSecondmentInput(validInput)).toEqual([]);
  });

  it('should require requestingOrgId', () => {
    const errors = validateSecondmentInput({ ...validInput, requestingOrgId: '' });
    expect(errors).toContain('requestingOrgId is required');
  });

  it('should require lendingOrgId', () => {
    const errors = validateSecondmentInput({ ...validInput, lendingOrgId: '' });
    expect(errors).toContain('lendingOrgId is required');
  });

  it('should reject same requesting and lending org', () => {
    const errors = validateSecondmentInput({ ...validInput, requestingOrgId: 'org-1', lendingOrgId: 'org-1' });
    expect(errors).toContain('requestingOrgId and lendingOrgId must be different');
  });

  it('should require borrowedEmployeeId', () => {
    const errors = validateSecondmentInput({ ...validInput, borrowedEmployeeId: '' });
    expect(errors).toContain('borrowedEmployeeId is required');
  });

  it('should reject revenue sharing ratio not summing to 100', () => {
    const errors = validateSecondmentInput({
      ...validInput,
      revenueSharingRatio: { requestingOrg: 60, lendingOrg: 50 },
    });
    expect(errors).toContain('revenueSharingRatio must sum to 100');
  });
});

// ============================================================
// requestSecondment
// ============================================================

describe('requestSecondment', () => {
  beforeEach(() => vi.clearAllMocks());

  it('should reject invalid input', async () => {
    await expect(
      requestSecondment({
        requestingOrgId: '',
        lendingOrgId: 'org-lend',
        borrowedEmployeeId: 'emp-1',
        startDate: pastDate,
        revenueSharingRatio: { requestingOrg: 60, lendingOrg: 40 },
      }),
    ).rejects.toThrow('requestingOrgId is required');
  });

  it('should insert into Supabase and return mapped agreement', async () => {
    const dbRow = makeDbRow();
    mockFrom.mockReturnValueOnce(singleChain(dbRow));

    const result = await requestSecondment({
      requestingOrgId: 'org-req',
      lendingOrgId: 'org-lend',
      borrowedEmployeeId: 'emp-1',
      startDate: pastDate,
      revenueSharingRatio: { requestingOrg: 60, lendingOrg: 40 },
    });

    expect(result.id).toBe('agr-1');
    expect(result.status).toBe('pending');
    expect(result.requestingOrgId).toBe('org-req');
    expect(result.lendingOrgId).toBe('org-lend');
    expect(result.borrowedEmployeeId).toBe('emp-1');
    expect(mockFrom).toHaveBeenCalledWith('collaboration_agreements');
  });

  it('should throw on Supabase error', async () => {
    mockFrom.mockReturnValueOnce(singleChain(null, { message: 'db error' }));

    await expect(
      requestSecondment({
        requestingOrgId: 'org-req',
        lendingOrgId: 'org-lend',
        borrowedEmployeeId: 'emp-1',
        startDate: pastDate,
        revenueSharingRatio: { requestingOrg: 60, lendingOrg: 40 },
      }),
    ).rejects.toThrow('Failed to create secondment request: db error');
  });
});

// ============================================================
// approveSecondment
// ============================================================

describe('approveSecondment', () => {
  beforeEach(() => vi.clearAllMocks());

  it('should throw when agreement not found', async () => {
    mockFrom.mockReturnValueOnce(singleChain(null, { message: 'not found' }));

    await expect(approveSecondment('bad-id')).rejects.toThrow('Agreement not found');
  });

  it('should throw when agreement is not pending', async () => {
    mockFrom.mockReturnValueOnce(singleChain(makeDbRow({ status: 'active' })));

    await expect(approveSecondment('agr-1')).rejects.toThrow(
      "Cannot approve agreement with status 'active'; must be 'pending'",
    );
  });

  it('should update status to active and return mapped agreement', async () => {
    // Fetch existing
    mockFrom.mockReturnValueOnce(singleChain(makeDbRow({ status: 'pending' })));
    // Update
    mockFrom.mockReturnValueOnce(singleChain(makeDbRow({ status: 'active' })));

    const result = await approveSecondment('agr-1');

    expect(result.status).toBe('active');
    expect(result.id).toBe('agr-1');
  });

  it('should throw on update failure', async () => {
    mockFrom.mockReturnValueOnce(singleChain(makeDbRow({ status: 'pending' })));
    mockFrom.mockReturnValueOnce(singleChain(null, { message: 'update failed' }));

    await expect(approveSecondment('agr-1')).rejects.toThrow('Failed to approve secondment');
  });
});

// ============================================================
// rejectSecondment
// ============================================================

describe('rejectSecondment', () => {
  beforeEach(() => vi.clearAllMocks());

  it('should throw when agreement not found', async () => {
    mockFrom.mockReturnValueOnce(singleChain(null, { message: 'not found' }));

    await expect(rejectSecondment('bad-id')).rejects.toThrow('Agreement not found');
  });

  it('should throw when agreement is not pending', async () => {
    mockFrom.mockReturnValueOnce(singleChain(makeDbRow({ status: 'active' })));

    await expect(rejectSecondment('agr-1')).rejects.toThrow(
      "Cannot reject agreement with status 'active'; must be 'pending'",
    );
  });

  it('should update status to cancelled and return mapped agreement', async () => {
    mockFrom.mockReturnValueOnce(singleChain(makeDbRow({ status: 'pending' })));
    mockFrom.mockReturnValueOnce(singleChain(makeDbRow({ status: 'cancelled' })));

    const result = await rejectSecondment('agr-1');

    expect(result.status).toBe('cancelled');
  });
});

// ============================================================
// completeSecondment
// ============================================================

describe('completeSecondment', () => {
  beforeEach(() => vi.clearAllMocks());

  it('should throw when agreement not found', async () => {
    mockFrom.mockReturnValueOnce(singleChain(null, { message: 'not found' }));

    await expect(completeSecondment('bad-id')).rejects.toThrow('Agreement not found');
  });

  it('should throw when agreement is not active', async () => {
    mockFrom.mockReturnValueOnce(singleChain(makeDbRow({ status: 'pending' })));

    await expect(completeSecondment('agr-1')).rejects.toThrow(
      "Cannot complete agreement with status 'pending'; must be 'active'",
    );
  });

  it('should update status to completed and return mapped agreement', async () => {
    mockFrom.mockReturnValueOnce(singleChain(makeDbRow({ status: 'active' })));
    mockFrom.mockReturnValueOnce(singleChain(makeDbRow({ status: 'completed' })));

    const result = await completeSecondment('agr-1');

    expect(result.status).toBe('completed');
  });

  it('should throw on update failure', async () => {
    mockFrom.mockReturnValueOnce(singleChain(makeDbRow({ status: 'active' })));
    mockFrom.mockReturnValueOnce(singleChain(null, { message: 'update failed' }));

    await expect(completeSecondment('agr-1')).rejects.toThrow('Failed to complete secondment');
  });
});

// ============================================================
// hasTemporaryAccess
// ============================================================

describe('hasTemporaryAccess', () => {
  beforeEach(() => vi.clearAllMocks());

  it('should return true when active agreement exists within date range', async () => {
    const row = makeDbRow({
      status: 'active',
      start_date: '2020-01-01T00:00:00Z',
      end_date: '2099-12-31T23:59:59Z',
    });
    mockFrom.mockReturnValueOnce(buildChain({ data: [row], error: null }));

    const result = await hasTemporaryAccess('emp-1', 'org-req');
    expect(result).toBe(true);
  });

  it('should return false when no agreements exist', async () => {
    mockFrom.mockReturnValueOnce(buildChain({ data: [], error: null }));

    const result = await hasTemporaryAccess('emp-1', 'org-req');
    expect(result).toBe(false);
  });

  it('should return false when agreement exists but is past endDate', async () => {
    const row = makeDbRow({
      status: 'active',
      end_date: '2020-01-01T00:00:00Z',
    });
    mockFrom.mockReturnValueOnce(buildChain({ data: [row], error: null }));

    const result = await hasTemporaryAccess('emp-1', 'org-req');
    expect(result).toBe(false);
  });

  it('should throw on Supabase error', async () => {
    mockFrom.mockReturnValueOnce(buildChain({ data: null, error: { message: 'db error' } }));

    await expect(hasTemporaryAccess('emp-1', 'org-req')).rejects.toThrow(
      'Failed to check temporary access: db error',
    );
  });
});

// ============================================================
// getActiveSecondments
// ============================================================

describe('getActiveSecondments', () => {
  beforeEach(() => vi.clearAllMocks());

  it('should return all active agreements for an org', async () => {
    const rows = [
      makeDbRow({ id: 'agr-1', status: 'active' }),
      makeDbRow({ id: 'agr-2', status: 'active', requesting_org_id: 'org-other', lending_org_id: 'org-req' }),
    ];
    mockFrom.mockReturnValueOnce(buildChain({ data: rows, error: null }));

    const result = await getActiveSecondments('org-req');

    expect(result).toHaveLength(2);
    expect(result[0].id).toBe('agr-1');
    expect(result[1].id).toBe('agr-2');
  });

  it('should return empty array when no active agreements', async () => {
    mockFrom.mockReturnValueOnce(buildChain({ data: [], error: null }));

    const result = await getActiveSecondments('org-req');
    expect(result).toEqual([]);
  });

  it('should throw on Supabase error', async () => {
    mockFrom.mockReturnValueOnce(buildChain({ data: null, error: { message: 'db error' } }));

    await expect(getActiveSecondments('org-req')).rejects.toThrow(
      'Failed to fetch active secondments: db error',
    );
  });
});


// ---- Helper for insert chains (no .single()) ----

function insertChain(error: unknown = null): Record<string, unknown> {
  const chain: Record<string, unknown> = {};
  const self = () => chain;
  chain.insert = vi.fn().mockImplementation(self);
  chain.select = vi.fn().mockImplementation(self);
  chain.eq = vi.fn().mockImplementation(self);
  // Resolve as thenable so await works on the chain directly
  chain.then = (res: (v: unknown) => void, rej?: (e: unknown) => void) =>
    Promise.resolve({ data: null, error }).then(res, rej);
  return chain;
}

// ============================================================
// computeCollaborationShares (pure function)
// Requirements: 8.4
// ============================================================

describe('computeCollaborationShares', () => {
  it('should split revenue according to the ratio', () => {
    const result = computeCollaborationShares(10000, { requestingOrg: 60, lendingOrg: 40 });
    expect(result.requestingOrgShare).toBe(6000);
    expect(result.lendingOrgShare).toBe(4000);
  });

  it('should handle 50/50 split', () => {
    const result = computeCollaborationShares(10000, { requestingOrg: 50, lendingOrg: 50 });
    expect(result.requestingOrgShare).toBe(5000);
    expect(result.lendingOrgShare).toBe(5000);
  });

  it('should handle 100/0 split', () => {
    const result = computeCollaborationShares(5000, { requestingOrg: 100, lendingOrg: 0 });
    expect(result.requestingOrgShare).toBe(5000);
    expect(result.lendingOrgShare).toBe(0);
  });

  it('should handle 0/100 split', () => {
    const result = computeCollaborationShares(5000, { requestingOrg: 0, lendingOrg: 100 });
    expect(result.requestingOrgShare).toBe(0);
    expect(result.lendingOrgShare).toBe(5000);
  });

  it('shares should sum to totalRevenue', () => {
    const result = computeCollaborationShares(9999, { requestingOrg: 70, lendingOrg: 30 });
    expect(result.requestingOrgShare + result.lendingOrgShare).toBeCloseTo(9999, 2);
  });

  it('should handle zero revenue', () => {
    const result = computeCollaborationShares(0, { requestingOrg: 60, lendingOrg: 40 });
    expect(result.requestingOrgShare).toBe(0);
    expect(result.lendingOrgShare).toBe(0);
  });
});

// ============================================================
// distributeCollaborationRevenue
// Requirements: 8.4, 8.6
// ============================================================

describe('distributeCollaborationRevenue', () => {
  beforeEach(() => vi.clearAllMocks());

  it('should reject non-positive totalRevenue', async () => {
    await expect(distributeCollaborationRevenue('agr-1', 0)).rejects.toThrow(
      'Validation failed: totalRevenue must be a positive number',
    );
    await expect(distributeCollaborationRevenue('agr-1', -100)).rejects.toThrow(
      'Validation failed: totalRevenue must be a positive number',
    );
  });

  it('should throw when agreement not found', async () => {
    mockFrom.mockReturnValueOnce(singleChain(null, { message: 'not found' }));

    await expect(distributeCollaborationRevenue('bad-id', 10000)).rejects.toThrow(
      'Agreement not found',
    );
  });

  it('should throw when agreement is not active', async () => {
    mockFrom.mockReturnValueOnce(singleChain(makeDbRow({ status: 'pending' })));

    await expect(distributeCollaborationRevenue('agr-1', 10000)).rejects.toThrow(
      "Cannot distribute revenue for agreement with status 'pending'; must be 'active'",
    );
  });

  it('should distribute revenue and return result for active agreement', async () => {
    // Fetch agreement
    mockFrom.mockReturnValueOnce(
      singleChain(
        makeDbRow({
          status: 'active',
          revenue_sharing_ratio: { requestingOrg: 60, lendingOrg: 40 },
        }),
      ),
    );
    // Insert requesting org revenue
    mockFrom.mockReturnValueOnce(insertChain(null));
    // Insert lending org revenue
    mockFrom.mockReturnValueOnce(insertChain(null));

    const result = await distributeCollaborationRevenue('agr-1', 10000);

    expect(result.agreementId).toBe('agr-1');
    expect(result.totalRevenue).toBe(10000);
    expect(result.requestingOrgShare).toBe(6000);
    expect(result.lendingOrgShare).toBe(4000);
    expect(result.requestingOrgId).toBe('org-req');
    expect(result.lendingOrgId).toBe('org-lend');
    // 3 calls: 1 select agreement + 2 inserts
    expect(mockFrom).toHaveBeenCalledTimes(3);
    expect(mockFrom).toHaveBeenCalledWith('collaboration_agreements');
    expect(mockFrom).toHaveBeenCalledWith('revenue_records');
  });

  it('should throw when requesting org insert fails', async () => {
    mockFrom.mockReturnValueOnce(
      singleChain(makeDbRow({ status: 'active' })),
    );
    mockFrom.mockReturnValueOnce(insertChain({ message: 'insert failed' }));

    await expect(distributeCollaborationRevenue('agr-1', 10000)).rejects.toThrow(
      'Failed to record requesting org revenue: insert failed',
    );
  });

  it('should throw when lending org insert fails', async () => {
    mockFrom.mockReturnValueOnce(
      singleChain(makeDbRow({ status: 'active' })),
    );
    mockFrom.mockReturnValueOnce(insertChain(null));
    mockFrom.mockReturnValueOnce(insertChain({ message: 'insert failed' }));

    await expect(distributeCollaborationRevenue('agr-1', 10000)).rejects.toThrow(
      'Failed to record lending org revenue: insert failed',
    );
  });
});
