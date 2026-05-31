// ============================================================
// FinanceService — Unit Tests
// Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7
// ============================================================

import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockFrom = vi.hoisted(() => vi.fn());
const mockRpc = vi.hoisted(() => vi.fn());
const mockIsLocalSqlitePersistence = vi.hoisted(() => vi.fn(() => false));
const mockCreateSupabaseServiceRoleClient = vi.hoisted(() => vi.fn(() => null));

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServer: vi.fn().mockResolvedValue({ from: mockFrom, rpc: mockRpc }),
}));

vi.mock('@/lib/data-provider', () => ({
  isLocalSqlitePersistence: mockIsLocalSqlitePersistence,
}));

vi.mock('@/lib/supabase/service-role', () => ({
  createSupabaseServiceRoleClient: mockCreateSupabaseServiceRoleClient,
}));

import {
  importRevenue,
  setDistributionRatio,
  getDistributionRatio,
  calculateDistribution,
  executeDistribution,
  getWalletBalance,
  getWalletTransactions,
  validateDistributionRatio,
  computeDistributionShares,
  computeEmployeeAllocations,
  sumEmployeeDistributionPayout,
  recordOrganizationCreditSpend,
  transferFounderCreditToOrganization,
  getUserPersonalCreditBalance,
  applyUserCreditPurchase,
  ensureUserSignupCredits,
} from './finance';

function buildChain(result: { data?: unknown; error?: unknown }): Record<string, unknown> {
  const chain: Record<string, unknown> = {};
  const self = () => chain;
  chain.select = vi.fn().mockImplementation(self);
  chain.insert = vi.fn().mockImplementation(self);
  chain.update = vi.fn().mockImplementation(self);
  chain.eq = vi.fn().mockImplementation(self);
  chain.single = vi.fn().mockReturnValue(Promise.resolve(result));
  chain.maybeSingle = vi.fn().mockReturnValue(Promise.resolve(result));
  chain.then = (res: (v: unknown) => void, rej?: (e: unknown) => void) =>
    Promise.resolve(result).then(res, rej);
  return chain;
}

function singleChain(data: unknown, error: unknown = null) {
  return buildChain({ data, error });
}
function eqChain(data: unknown, error: unknown = null) {
  return buildChain({ data, error });
}
function insertChain(error: unknown = null) {
  return buildChain({ error });
}

describe('FinanceService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRpc.mockReset();
    mockIsLocalSqlitePersistence.mockReturnValue(false);
    mockCreateSupabaseServiceRoleClient.mockReturnValue(null);
  });

  describe('validateDistributionRatio', () => {
    it('should return no errors when ratio sums to 100', () => {
      expect(validateDistributionRatio({ humanFounderPercent: 70, aiEmployeePercent: 30 })).toEqual([]);
    });
    it('should return error when ratio does not sum to 100', () => {
      const errors = validateDistributionRatio({ humanFounderPercent: 60, aiEmployeePercent: 30 });
      expect(errors).toHaveLength(1);
      expect(errors[0]).toContain('must equal 100');
    });
    it('should return error for non-number values', () => {
      const errors = validateDistributionRatio({ humanFounderPercent: 'abc' as unknown as number, aiEmployeePercent: 30 });
      expect(errors.length).toBeGreaterThan(0);
    });
  });

  describe('computeDistributionShares', () => {
    it('should compute correct shares for 70/30 split', () => {
      const { humanShare, aiShare } = computeDistributionShares(1000, { humanFounderPercent: 70, aiEmployeePercent: 30 });
      expect(humanShare).toBe(700);
      expect(aiShare).toBe(300);
    });
    it('should compute correct shares for 50/50 split', () => {
      const { humanShare, aiShare } = computeDistributionShares(200, { humanFounderPercent: 50, aiEmployeePercent: 50 });
      expect(humanShare).toBe(100);
      expect(aiShare).toBe(100);
    });
  });

  describe('computeEmployeeAllocations', () => {
    it('should allocate proportionally by coefficient', () => {
      const allocations = computeEmployeeAllocations(300, [
        { employeeId: 'e1', coefficient: 1.0 },
        { employeeId: 'e2', coefficient: 0.5 },
      ]);
      expect(allocations).toHaveLength(2);
      expect(allocations[0].allocatedAmount).toBe(200);
      expect(allocations[1].allocatedAmount).toBe(100);
    });
    it('should return empty array for no employees', () => {
      expect(computeEmployeeAllocations(300, [])).toEqual([]);
    });
    it('should return zero allocations when all coefficients are zero', () => {
      const allocations = computeEmployeeAllocations(300, [{ employeeId: 'e1', coefficient: 0 }]);
      expect(allocations[0].allocatedAmount).toBe(0);
    });
  });

  describe('sumEmployeeDistributionPayout', () => {
    it('should sum positive employee allocation amounts', () => {
      expect(
        sumEmployeeDistributionPayout({
          employeeAllocations: [
            { employeeId: 'e1', contributionCoefficient: 1, allocatedAmount: 200 },
            { employeeId: 'e2', contributionCoefficient: 0.5, allocatedAmount: 100 },
            { employeeId: 'e3', contributionCoefficient: 1, allocatedAmount: 0 },
          ],
        }),
      ).toBe(300);
    });
    it('should return 0 for empty allocations', () => {
      expect(sumEmployeeDistributionPayout({ employeeAllocations: [] })).toBe(0);
    });
  });

  describe('importRevenue', () => {
    it('should reject when organizationId is empty', async () => {
      await expect(importRevenue({ organizationId: '', amount: 100, sourceDescription: 'ad', importedBy: 'u1' })).rejects.toThrow('organizationId is required');
    });
    it('should reject when amount is not positive', async () => {
      await expect(importRevenue({ organizationId: 'org1', amount: -5, sourceDescription: 'ad', importedBy: 'u1' })).rejects.toThrow('amount must be a positive number');
    });
    it('should reject when sourceDescription is empty', async () => {
      await expect(importRevenue({ organizationId: 'org1', amount: 100, sourceDescription: '', importedBy: 'u1' })).rejects.toThrow('sourceDescription is required');
    });
    it('should reject when importedBy is empty', async () => {
      await expect(importRevenue({ organizationId: 'org1', amount: 100, sourceDescription: 'ad', importedBy: '' })).rejects.toThrow('importedBy is required');
    });
    it('should insert into Supabase and return mapped RevenueRecord', async () => {
      const dbRow = {
        id: 'rev-1', organization_id: 'org-1', amount: '500.00',
        source_description: 'Ad revenue', imported_by: 'founder-1', import_timestamp: '2024-06-01T00:00:00Z',
      };
      mockFrom.mockReturnValueOnce(singleChain(dbRow));
      const result = await importRevenue({ organizationId: 'org-1', amount: 500, sourceDescription: 'Ad revenue', importedBy: 'founder-1' });
      expect(result).toEqual({
        id: 'rev-1', organizationId: 'org-1', amount: 500, sourceDescription: 'Ad revenue',
        importedBy: 'founder-1', importTimestamp: new Date('2024-06-01T00:00:00Z'),
      });
      expect(mockFrom).toHaveBeenCalledWith('revenue_records');
    });
    it('should throw on Supabase error', async () => {
      mockFrom.mockReturnValueOnce(singleChain(null, { message: 'db error' }));
      await expect(importRevenue({ organizationId: 'org-1', amount: 100, sourceDescription: 'x', importedBy: 'u1' })).rejects.toThrow('Failed to import revenue: db error');
    });
  });

  describe('setDistributionRatio', () => {
    it('should reject when ratio does not sum to 100', async () => {
      await expect(setDistributionRatio('org-1', { humanFounderPercent: 60, aiEmployeePercent: 30 })).rejects.toThrow('must equal 100');
    });
    it('should update organizations table on valid ratio', async () => {
      mockFrom.mockReturnValueOnce(eqChain(null, null));
      await setDistributionRatio('org-1', { humanFounderPercent: 70, aiEmployeePercent: 30 });
      expect(mockFrom).toHaveBeenCalledWith('organizations');
    });
    it('should throw on Supabase error', async () => {
      mockFrom.mockReturnValueOnce(eqChain(null, { message: 'update failed' }));
      await expect(setDistributionRatio('org-1', { humanFounderPercent: 50, aiEmployeePercent: 50 })).rejects.toThrow('Failed to set distribution ratio: update failed');
    });
  });

  describe('getDistributionRatio', () => {
    it('should return the distribution ratio from organizations', async () => {
      mockFrom.mockReturnValueOnce(singleChain({ distribution_ratio: { humanFounderPercent: 70, aiEmployeePercent: 30 } }));
      const ratio = await getDistributionRatio('org-1');
      expect(ratio).toEqual({ humanFounderPercent: 70, aiEmployeePercent: 30 });
    });
    it('should throw when org not found', async () => {
      mockFrom.mockReturnValueOnce(singleChain(null, { message: 'not found' }));
      await expect(getDistributionRatio('bad-org')).rejects.toThrow('Failed to get distribution ratio');
    });
  });

  describe('calculateDistribution', () => {
    it('should compute a distribution plan from revenue record', async () => {
      mockFrom.mockReturnValueOnce(singleChain({ id: 'rev-1', organization_id: 'org-1', amount: '1000.00', source_description: 'ads', imported_by: 'f1', import_timestamp: '2024-01-01T00:00:00Z' }));
      mockFrom.mockReturnValueOnce(singleChain({ distribution_ratio: { humanFounderPercent: 70, aiEmployeePercent: 30 } }));
      mockFrom.mockReturnValueOnce(eqChain([{ id: 'e1', contribution_coefficient: 1.0 }, { id: 'e2', contribution_coefficient: 0.5 }]));
      const plan = await calculateDistribution('rev-1');
      expect(plan.totalAmount).toBe(1000);
      expect(plan.humanShare).toBe(700);
      expect(plan.aiShare).toBe(300);
      expect(plan.employeeAllocations).toHaveLength(2);
      expect(plan.employeeAllocations[0].allocatedAmount).toBe(200);
      expect(plan.employeeAllocations[1].allocatedAmount).toBe(100);
    });
    it('should throw when revenue record not found', async () => {
      mockFrom.mockReturnValueOnce(singleChain(null, { message: 'not found' }));
      await expect(calculateDistribution('bad-rev')).rejects.toThrow('Failed to fetch revenue record');
    });
  });

  describe('executeDistribution', () => {
    it('should create distribution record and update wallets', async () => {
      const plan = {
        id: 'plan-rev-1', revenueId: 'rev-1', totalAmount: 1000, humanShare: 700, aiShare: 300,
        employeeAllocations: [
          { employeeId: 'e1', contributionCoefficient: 1.0, allocatedAmount: 200 },
          { employeeId: 'e2', contributionCoefficient: 0.5, allocatedAmount: 100 },
        ],
      };
      mockFrom.mockReturnValueOnce(singleChain({ organization_id: 'org-1' }));
      mockFrom.mockReturnValueOnce(singleChain({ distribution_ratio: { humanFounderPercent: 70, aiEmployeePercent: 30 } }));
      mockFrom.mockReturnValueOnce(singleChain({
        id: 'dist-1', revenue_record_id: 'rev-1', total_amount: '1000.00', human_share: '700.00', ai_share: '300.00',
        ratio_applied: { humanFounderPercent: 70, aiEmployeePercent: 30 },
        employee_allocations: plan.employeeAllocations, executed_at: '2024-06-01T00:00:00Z',
      }));
      mockFrom.mockReturnValueOnce(singleChain({ id: 'w1', distributed_earnings: '0.00' }));
      mockFrom.mockReturnValueOnce(eqChain(null, null));
      mockFrom.mockReturnValueOnce(insertChain(null));
      mockFrom.mockReturnValueOnce(singleChain({ id: 'w2', distributed_earnings: '50.00' }));
      mockFrom.mockReturnValueOnce(eqChain(null, null));
      mockFrom.mockReturnValueOnce(insertChain(null));
      mockRpc.mockResolvedValueOnce({ data: 700, error: null });
      const result = await executeDistribution(plan);
      expect(result.id).toBe('dist-1');
      expect(result.totalAmount).toBe(1000);
      expect(result.humanShare).toBe(700);
      expect(result.aiShare).toBe(300);
      expect(result.ratioApplied).toEqual({ humanFounderPercent: 70, aiEmployeePercent: 30 });
      expect(mockRpc).toHaveBeenCalledWith('apply_organization_credit_out', {
        p_organization_id: 'org-1',
        p_amount: 300,
        p_reason: 'Distribution to AI employees',
        p_reference_type: 'distribution',
        p_reference_id: 'dist-1',
      });
    });
    it('should skip credit RPC when employee payout is zero', async () => {
      const plan = {
        id: 'plan-rev-1',
        revenueId: 'rev-1',
        totalAmount: 100,
        humanShare: 100,
        aiShare: 0,
        employeeAllocations: [] as { employeeId: string; contributionCoefficient: number; allocatedAmount: number }[],
      };
      mockFrom.mockReturnValueOnce(singleChain({ organization_id: 'org-1' }));
      mockFrom.mockReturnValueOnce(singleChain({ distribution_ratio: { humanFounderPercent: 100, aiEmployeePercent: 0 } }));
      mockFrom.mockReturnValueOnce(
        singleChain({
          id: 'dist-z',
          revenue_record_id: 'rev-1',
          total_amount: '100.00',
          human_share: '100.00',
          ai_share: '0.00',
          ratio_applied: { humanFounderPercent: 100, aiEmployeePercent: 0 },
          employee_allocations: [],
          executed_at: '2024-06-01T00:00:00Z',
        }),
      );
      mockFrom.mockReturnValueOnce(insertChain(null));
      mockFrom.mockReturnValueOnce(insertChain(null));
      await executeDistribution(plan);
      expect(mockRpc).not.toHaveBeenCalled();
    });
    it('should throw when revenue record not found during execution', async () => {
      mockFrom.mockReturnValueOnce(singleChain(null, { message: 'not found' }));
      await expect(executeDistribution({
        id: 'plan-1', revenueId: 'bad-rev', totalAmount: 100, humanShare: 70, aiShare: 30, employeeAllocations: [],
      })).rejects.toThrow('Failed to fetch revenue record');
    });
  });

  describe('getWalletBalance', () => {
    it('should return wallet balance for an employee', async () => {
      mockFrom.mockReturnValueOnce(singleChain({ employee_id: 'e1', pending_earnings: '100.00', distributed_earnings: '500.00', credit_balance: '10' }));
      const balance = await getWalletBalance('e1');
      expect(balance).toEqual({ employeeId: 'e1', pendingEarnings: 100, distributedEarnings: 500, creditBalance: 10 });
    });
    it('should throw when wallet not found', async () => {
      mockFrom.mockReturnValueOnce(singleChain(null, { message: 'not found' }));
      await expect(getWalletBalance('bad-emp')).rejects.toThrow('Failed to get wallet balance');
    });
  });

  describe('recordOrganizationCreditSpend', () => {
    it('should call withdraw_organization_credit_to_founder RPC', async () => {
      mockRpc.mockResolvedValueOnce({
        data: { organizationBalanceAfter: 90, userBalanceAfter: 10 },
        error: null,
      });
      const out = await recordOrganizationCreditSpend({
        organizationId: 'org-1',
        amount: 10,
        reason: 'test',
      });
      expect(out).toEqual({ organizationBalanceAfter: 90, userBalanceAfter: 10 });
      expect(mockRpc).toHaveBeenCalledWith('withdraw_organization_credit_to_founder', {
        p_organization_id: 'org-1',
        p_amount: 10,
        p_reason: 'test',
      });
    });
    it('should reject invalid amount', async () => {
      await expect(
        recordOrganizationCreditSpend({ organizationId: 'org-1', amount: 0, reason: 'x' }),
      ).rejects.toThrow('amount must be a positive number');
    });
  });

  describe('getUserPersonalCreditBalance', () => {
    it('should return numeric balance when row exists', async () => {
      mockFrom.mockReturnValueOnce(eqChain({ credit_balance: '42.5' }));
      const bal = await getUserPersonalCreditBalance('user-1');
      expect(bal).toBe(42.5);
      expect(mockFrom).toHaveBeenCalledWith('user_credit_wallets');
    });
    it('should return 0 when no wallet row', async () => {
      mockFrom.mockReturnValueOnce(eqChain(null, null));
      const bal = await getUserPersonalCreditBalance('user-1');
      expect(bal).toBe(0);
    });
  });

  describe('applyUserCreditPurchase', () => {
    it('should use workflow client when local sqlite persistence', async () => {
      mockIsLocalSqlitePersistence.mockReturnValue(true);
      mockRpc.mockResolvedValueOnce({
        data: { ok: true, userBalanceAfter: 100, deduplicated: false },
        error: null,
      });
      const out = await applyUserCreditPurchase({
        userId: 'u1',
        amount: 50,
        idempotencyKey: 'k1',
        provider: 'dev_mock',
      });
      expect(out).toEqual({ userBalanceAfter: 100, deduplicated: false });
      expect(mockCreateSupabaseServiceRoleClient).not.toHaveBeenCalled();
    });
    it('should use service role client when not local', async () => {
      const adminRpc = vi.fn().mockResolvedValue({
        data: { ok: true, userBalanceAfter: 200, deduplicated: true },
        error: null,
      });
      mockCreateSupabaseServiceRoleClient.mockReturnValue({ rpc: adminRpc } as never);
      const out = await applyUserCreditPurchase({
        userId: 'u1',
        amount: 1,
        idempotencyKey: 'idem-1',
        provider: 'stripe',
        externalRef: 'pi_x',
      });
      expect(out).toEqual({ userBalanceAfter: 200, deduplicated: true });
      expect(adminRpc).toHaveBeenCalledWith('apply_user_credit_purchase', {
        p_user_id: 'u1',
        p_amount: 1,
        p_idempotency_key: 'idem-1',
        p_provider: 'stripe',
        p_external_ref: 'pi_x',
        p_memo: '',
      });
    });
    it('should throw when service role missing on hosted', async () => {
      await expect(
        applyUserCreditPurchase({
          userId: 'u1',
          amount: 1,
          idempotencyKey: 'k',
          provider: 'p',
        }),
      ).rejects.toThrow('SUPABASE_SERVICE_ROLE_KEY is required');
    });
  });

  describe('ensureUserSignupCredits', () => {
    it('applies signup credits for rollout-eligible users', async () => {
      mockIsLocalSqlitePersistence.mockReturnValue(true);
      mockRpc.mockResolvedValueOnce({
        data: { ok: true, userBalanceAfter: 3000, deduplicated: false },
        error: null,
      });

      const out = await ensureUserSignupCredits({
        userId: 'u-new',
        userCreatedAt: '2026-05-01T00:00:00.000Z',
      });

      expect(out).toEqual({ userBalanceAfter: 3000, deduplicated: false });
      expect(mockRpc).toHaveBeenCalledWith('apply_user_credit_purchase', {
        p_user_id: 'u-new',
        p_amount: 3000,
        p_idempotency_key: 'signup_bonus:u-new',
        p_provider: 'system_signup_bonus',
        p_external_ref: '',
        p_memo: 'Signup bonus',
      });
    });

    it('skips users created before rollout', async () => {
      const out = await ensureUserSignupCredits({
        userId: 'u-old',
        userCreatedAt: '2026-01-01T00:00:00.000Z',
      });
      expect(out).toBeNull();
      expect(mockRpc).not.toHaveBeenCalled();
    });
  });

  describe('transferFounderCreditToOrganization', () => {
    it('transfers startup credits from founder to organization', async () => {
      mockRpc.mockResolvedValueOnce({
        data: { organizationBalanceAfter: 1200, userBalanceAfter: 1800 },
        error: null,
      });

      const out = await transferFounderCreditToOrganization({
        organizationId: 'org-1',
        founderUserId: 'u1',
        amount: 1200,
        reason: 'Organization startup credit',
      });

      expect(out).toEqual({ organizationBalanceAfter: 1200, userBalanceAfter: 1800 });
      expect(mockRpc).toHaveBeenCalledWith('transfer_founder_credit_to_organization', {
        p_organization_id: 'org-1',
        p_actor_user_id: 'u1',
        p_amount: 1200,
        p_reason: 'Organization startup credit',
      });
    });

    it('throws on rpc error', async () => {
      mockRpc.mockResolvedValueOnce({
        data: null,
        error: { message: 'insufficient user credit' },
      });
      await expect(
        transferFounderCreditToOrganization({
          organizationId: 'org-1',
          founderUserId: 'u1',
          amount: 1200,
          reason: 'Organization startup credit',
        }),
      ).rejects.toThrow('insufficient user credit');
    });
  });

  describe('getWalletTransactions', () => {
    it('should return transactions for an employee wallet', async () => {
      mockFrom.mockReturnValueOnce(singleChain({ id: 'w1' }));
      mockFrom.mockReturnValueOnce(eqChain([{
        id: 'tx-1', wallet_id: 'w1', type: 'distribution', amount: '200.00', reference: 'distribution:dist-1', created_at: '2024-06-01T00:00:00Z',
      }]));
      const txns = await getWalletTransactions('e1');
      expect(txns).toHaveLength(1);
      expect(txns[0]).toEqual({
        id: 'tx-1', walletId: 'w1', type: 'distribution', amount: 200, reference: 'distribution:dist-1', createdAt: new Date('2024-06-01T00:00:00Z'),
      });
    });
    it('should throw when wallet not found', async () => {
      mockFrom.mockReturnValueOnce(singleChain(null, { message: 'not found' }));
      await expect(getWalletTransactions('bad-emp')).rejects.toThrow('Failed to find wallet');
    });
  });
});
