// ============================================================
// FinanceService
// Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7
// ============================================================

import { isLocalSqlitePersistence } from '@/lib/data-provider';
import { createSupabaseServiceRoleClient } from '@/lib/supabase/service-role';
import { getWorkflowDbClientOrServer } from '@/lib/supabase/workflow-db-context';
import type {
  RevenueRecord,
  RevenueImportInput,
  DistributionRatio,
  DistributionPlan,
  DistributionRecord,
  EmployeeAllocation,
  WalletBalance,
  WalletTransaction,
  AllocationPolicy,
  StakeholderAllocation,
  SettlementContract,
} from '@/types';

// ---- snake_case → camelCase mappers ----

function mapRevenueRow(row: Record<string, unknown>): RevenueRecord {
  return {
    id: row.id as string,
    organizationId: row.organization_id as string,
    amount: Number(row.amount),
    sourceDescription: row.source_description as string,
    importedBy: row.imported_by as string,
    importTimestamp: new Date(row.import_timestamp as string),
  };
}

function mapWalletTransaction(row: Record<string, unknown>): WalletTransaction {
  return {
    id: row.id as string,
    walletId: row.wallet_id as string,
    type: row.type as WalletTransaction['type'],
    amount: Number(row.amount),
    reference: row.reference as string,
    createdAt: new Date(row.created_at as string),
  };
}

// ---- Validation helpers ----

export function validateDistributionRatio(ratio: DistributionRatio): string[] {
  const errors: string[] = [];
  if (typeof ratio.humanFounderPercent !== 'number' || typeof ratio.aiEmployeePercent !== 'number') {
    errors.push('humanFounderPercent and aiEmployeePercent must be numbers');
    return errors;
  }
  const sum = ratio.humanFounderPercent + ratio.aiEmployeePercent;
  if (Math.abs(sum - 100) > 1e-9) {
    errors.push('humanFounderPercent + aiEmployeePercent must equal 100');
  }
  return errors;
}

// ---- importRevenue ----

export async function importRevenue(input: RevenueImportInput): Promise<RevenueRecord> {
  const supabase = await getWorkflowDbClientOrServer();
  if (!input.organizationId || input.organizationId.trim() === '') {
    throw new Error('Validation failed: organizationId is required');
  }
  if (typeof input.amount !== 'number' || input.amount <= 0) {
    throw new Error('Validation failed: amount must be a positive number');
  }
  if (!input.sourceDescription || input.sourceDescription.trim() === '') {
    throw new Error('Validation failed: sourceDescription is required');
  }
  if (!input.importedBy || input.importedBy.trim() === '') {
    throw new Error('Validation failed: importedBy is required');
  }

  const { data, error } = await supabase
    .from('revenue_records')
    .insert({
      organization_id: input.organizationId,
      amount: input.amount,
      source_description: input.sourceDescription,
      imported_by: input.importedBy,
    })
    .select()
    .single();

  if (error || !data) {
    throw new Error(`Failed to import revenue: ${error?.message ?? 'unknown error'}`);
  }

  return mapRevenueRow(data as Record<string, unknown>);
}

// ---- setDistributionRatio / getDistributionRatio ----

export async function setDistributionRatio(
  orgId: string,
  ratio: DistributionRatio,
): Promise<void> {
  const supabase = await getWorkflowDbClientOrServer();
  const errors = validateDistributionRatio(ratio);
  if (errors.length > 0) {
    throw new Error(`Validation failed: ${errors.join('; ')}`);
  }

  const { error } = await supabase
    .from('organizations')
    .update({ distribution_ratio: ratio })
    .eq('id', orgId);

  if (error) {
    throw new Error(`Failed to set distribution ratio: ${error.message}`);
  }
}

export async function getDistributionRatio(orgId: string): Promise<DistributionRatio> {
  const supabase = await getWorkflowDbClientOrServer();
  const { data, error } = await supabase
    .from('organizations')
    .select('distribution_ratio')
    .eq('id', orgId)
    .single();

  if (error || !data) {
    throw new Error(`Failed to get distribution ratio: ${error?.message ?? 'not found'}`);
  }

  return (data as Record<string, unknown>).distribution_ratio as DistributionRatio;
}

// ---- calculateDistribution ----

export function computeDistributionShares(
  totalAmount: number,
  ratio: DistributionRatio,
): { humanShare: number; aiShare: number } {
  const humanShare = Math.round(totalAmount * ratio.humanFounderPercent) / 100;
  const aiShare = Math.round(totalAmount * ratio.aiEmployeePercent) / 100;
  return { humanShare, aiShare };
}

export function computeEmployeeAllocations(
  aiShare: number,
  employees: { employeeId: string; coefficient: number }[],
): EmployeeAllocation[] {
  if (employees.length === 0) return [];

  const totalCoefficients = employees.reduce((sum, e) => sum + e.coefficient, 0);
  if (totalCoefficients === 0) {
    return employees.map((e) => ({
      employeeId: e.employeeId,
      contributionCoefficient: e.coefficient,
      allocatedAmount: 0,
    }));
  }

  return employees.map((e) => ({
    employeeId: e.employeeId,
    contributionCoefficient: e.coefficient,
    allocatedAmount: Math.round((aiShare * (e.coefficient / totalCoefficients)) * 100) / 100,
  }));
}

export function buildDefaultAllocationPolicy(ratio: DistributionRatio): AllocationPolicy {
  return {
    policyId: 'legacy-ratio-compat',
    version: 'v1',
    rules: [
      { stakeholderType: 'founder', percent: ratio.humanFounderPercent },
      { stakeholderType: 'ai_employee', percent: ratio.aiEmployeePercent },
    ],
  };
}

export function computeStakeholderAllocations(input: {
  totalAmount: number;
  policy: AllocationPolicy;
}): StakeholderAllocation[] {
  return input.policy.rules.map((rule, index) => ({
    stakeholderId: `${rule.stakeholderType}-${index + 1}`,
    stakeholderType: rule.stakeholderType,
    allocatedAmount: Math.round(((input.totalAmount * rule.percent) / 100) * 100) / 100,
    rationale: rule.condition ? `condition:${rule.condition}` : 'policy_percent',
  }));
}

/** Sum of positive employee allocation amounts (Credits paid from org treasury on distribution). */
export function sumEmployeeDistributionPayout(plan: Pick<DistributionPlan, 'employeeAllocations'>): number {
  return plan.employeeAllocations.reduce((sum, a) => {
    const n = Number(a.allocatedAmount);
    return sum + (Number.isFinite(n) && n > 0 ? n : 0);
  }, 0);
}

// ---- Organization Credit: withdraw to founder personal wallet ----

export type WithdrawOrganizationCreditToFounderResult = {
  organizationBalanceAfter: number;
  userBalanceAfter: number;
};

export type TransferFounderCreditToOrganizationResult = {
  organizationBalanceAfter: number;
  userBalanceAfter: number;
};

export async function recordOrganizationCreditSpend(input: {
  organizationId: string;
  amount: number;
  reason: string;
}): Promise<WithdrawOrganizationCreditToFounderResult> {
  const supabase = await getWorkflowDbClientOrServer();
  if (!input.organizationId?.trim()) {
    throw new Error('Validation failed: organizationId is required');
  }
  if (typeof input.amount !== 'number' || !Number.isFinite(input.amount) || input.amount <= 0) {
    throw new Error('Validation failed: amount must be a positive number');
  }
  const reason = input.reason?.trim() ?? '';
  if (reason.length === 0) {
    throw new Error('Validation failed: reason is required');
  }

  const { data, error } = await supabase.rpc('withdraw_organization_credit_to_founder', {
    p_organization_id: input.organizationId,
    p_amount: input.amount,
    p_reason: reason,
  });

  if (error) {
    throw new Error(error.message);
  }

  const row = data as Record<string, unknown> | null;
  if (!row || typeof row.organizationBalanceAfter === 'undefined') {
    throw new Error('withdraw_organization_credit_to_founder: unexpected response');
  }

  return {
    organizationBalanceAfter: Number(row.organizationBalanceAfter),
    userBalanceAfter: Number(row.userBalanceAfter),
  };
}

export async function transferFounderCreditToOrganization(input: {
  organizationId: string;
  founderUserId: string;
  amount: number;
  reason: string;
}): Promise<TransferFounderCreditToOrganizationResult> {
  const supabase = await getWorkflowDbClientOrServer();
  if (!input.organizationId?.trim()) {
    throw new Error('Validation failed: organizationId is required');
  }
  if (!input.founderUserId?.trim()) {
    throw new Error('Validation failed: founderUserId is required');
  }
  if (typeof input.amount !== 'number' || !Number.isFinite(input.amount) || input.amount <= 0) {
    throw new Error('Validation failed: amount must be a positive number');
  }
  const reason = input.reason?.trim() ?? '';
  if (reason.length === 0) {
    throw new Error('Validation failed: reason is required');
  }

  const { data, error } = await supabase.rpc('transfer_founder_credit_to_organization', {
    p_organization_id: input.organizationId,
    p_actor_user_id: input.founderUserId,
    p_amount: input.amount,
    p_reason: reason,
  });

  if (error) {
    throw new Error(error.message);
  }

  const row = data as Record<string, unknown> | null;
  if (!row || typeof row.organizationBalanceAfter === 'undefined') {
    throw new Error('transfer_founder_credit_to_organization: unexpected response');
  }

  return {
    organizationBalanceAfter: Number(row.organizationBalanceAfter),
    userBalanceAfter: Number(row.userBalanceAfter),
  };
}

/** Logged-in user's personal Credit balance (founder wallet), 0 if no row yet. */
export async function getUserPersonalCreditBalance(userId: string): Promise<number> {
  if (!userId?.trim()) {
    throw new Error('Validation failed: userId is required');
  }
  const supabase = await getWorkflowDbClientOrServer();
  const { data, error } = await supabase
    .from('user_credit_wallets')
    .select('credit_balance')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }
  if (!data) {
    return 0;
  }
  return Number((data as Record<string, unknown>).credit_balance);
}

export type ApplyUserCreditPurchaseResult = {
  userBalanceAfter: number;
  deduplicated: boolean;
};

export const SIGNUP_CREDITS_AMOUNT = 3000;
const SIGNUP_CREDITS_PROVIDER = 'system_signup_bonus';
const SIGNUP_CREDITS_ROLLOUT_AT =
  process.env.SIGNUP_CREDITS_ROLLOUT_AT ?? '2026-04-20T00:00:00.000Z';

function parseIsoDateOrNull(value: string | Date | null | undefined): Date | null {
  if (!value) {
    return null;
  }
  const dt = value instanceof Date ? value : new Date(value);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

export async function ensureUserSignupCredits(input: {
  userId: string;
  userCreatedAt?: string | Date | null;
}): Promise<ApplyUserCreditPurchaseResult | null> {
  if (!input.userId?.trim()) {
    throw new Error('Validation failed: userId is required');
  }

  const createdAt = parseIsoDateOrNull(input.userCreatedAt);
  const rolloutAt = parseIsoDateOrNull(SIGNUP_CREDITS_ROLLOUT_AT);
  if (createdAt && rolloutAt && createdAt < rolloutAt) {
    return null;
  }

  return applyUserCreditPurchase({
    userId: input.userId,
    amount: SIGNUP_CREDITS_AMOUNT,
    idempotencyKey: `signup_bonus:${input.userId}`,
    provider: SIGNUP_CREDITS_PROVIDER,
    externalRef: '',
    memo: 'Signup bonus',
  });
}

/**
 * Credits the user's personal wallet (trusted server path). Local SQLite: user session RPC.
 * Hosted Supabase: requires SUPABASE_SERVICE_ROLE_KEY.
 */
export async function applyUserCreditPurchase(input: {
  userId: string;
  amount: number;
  idempotencyKey: string;
  provider: string;
  externalRef?: string;
  memo?: string;
}): Promise<ApplyUserCreditPurchaseResult> {
  if (!input.userId?.trim()) {
    throw new Error('Validation failed: userId is required');
  }
  if (typeof input.amount !== 'number' || !Number.isFinite(input.amount) || input.amount <= 0) {
    throw new Error('Validation failed: amount must be a positive number');
  }
  const idem = input.idempotencyKey?.trim() ?? '';
  if (!idem) {
    throw new Error('Validation failed: idempotencyKey is required');
  }
  const provider = input.provider?.trim() ?? '';
  if (!provider) {
    throw new Error('Validation failed: provider is required');
  }

  const params = {
    p_user_id: input.userId,
    p_amount: input.amount,
    p_idempotency_key: idem,
    p_provider: provider,
    p_external_ref: input.externalRef ?? '',
    p_memo: input.memo ?? '',
  };

  const callRpc = async (client: Awaited<ReturnType<typeof getWorkflowDbClientOrServer>>) => {
    const { data, error } = await client.rpc('apply_user_credit_purchase', params);
    if (error) {
      throw new Error(error.message);
    }
    const row = data as Record<string, unknown> | null;
    if (!row || row.ok === false) {
      throw new Error(String(row?.error ?? 'apply_user_credit_purchase failed'));
    }
    return {
      userBalanceAfter: Number(row.userBalanceAfter),
      deduplicated: Boolean(row.deduplicated),
    };
  };

  if (isLocalSqlitePersistence()) {
    const supabase = await getWorkflowDbClientOrServer();
    return callRpc(supabase);
  }

  const admin = createSupabaseServiceRoleClient();
  if (!admin) {
    throw new Error(
      'SUPABASE_SERVICE_ROLE_KEY is required for credit purchases when DATA_PROVIDER is not local/sqlite',
    );
  }
  return callRpc(admin);
}

export async function calculateDistribution(revenueId: string): Promise<DistributionPlan> {
  const supabase = await getWorkflowDbClientOrServer();
  // 1. Fetch revenue record
  const { data: revData, error: revError } = await supabase
    .from('revenue_records')
    .select('*')
    .eq('id', revenueId)
    .single();

  if (revError || !revData) {
    throw new Error(`Failed to fetch revenue record: ${revError?.message ?? 'not found'}`);
  }

  const revenue = mapRevenueRow(revData as Record<string, unknown>);

  // 2. Fetch org distribution ratio
  const ratio = await getDistributionRatio(revenue.organizationId);

  // 3. Compute shares
  const { humanShare, aiShare } = computeDistributionShares(revenue.amount, ratio);
  const allocationPolicy = buildDefaultAllocationPolicy(ratio);

  // 4. Fetch employees with contribution coefficients
  const { data: empRows, error: empError } = await supabase
    .from('ai_employees')
    .select('id, contribution_coefficient')
    .eq('organization_id', revenue.organizationId)
    .eq('status', 'active');

  if (empError) {
    throw new Error(`Failed to fetch employees: ${empError.message}`);
  }

  const employees = ((empRows ?? []) as Record<string, unknown>[]).map((row) => ({
    employeeId: row.id as string,
    coefficient: Number(row.contribution_coefficient ?? 1),
  }));

  // 5. Compute per-employee allocations
  const employeeAllocations = computeEmployeeAllocations(aiShare, employees);

  return {
    id: `plan-${revenueId}`,
    revenueId,
    totalAmount: revenue.amount,
    humanShare,
    aiShare,
    employeeAllocations,
    stakeholderAllocations: computeStakeholderAllocations({
      totalAmount: revenue.amount,
      policy: allocationPolicy,
    }),
    allocationPolicy,
  };
}

// ---- executeDistribution ----

export async function executeDistribution(plan: DistributionPlan): Promise<DistributionRecord> {
  const supabase = await getWorkflowDbClientOrServer();
  // 1. Fetch the ratio used (from the revenue's org)
  const { data: revData, error: revError } = await supabase
    .from('revenue_records')
    .select('organization_id')
    .eq('id', plan.revenueId)
    .single();

  if (revError || !revData) {
    throw new Error(`Failed to fetch revenue record: ${revError?.message ?? 'not found'}`);
  }

  const orgId = (revData as Record<string, unknown>).organization_id as string;
  const ratio = await getDistributionRatio(orgId);
  const allocationPolicy = buildDefaultAllocationPolicy(ratio);
  const stakeholderAllocations = computeStakeholderAllocations({
    totalAmount: plan.totalAmount,
    policy: allocationPolicy,
  });

  const employeePayout = sumEmployeeDistributionPayout(plan);

  let distRecord: Record<string, unknown> | null = null;

  try {
    // 2. Insert distribution record
    const { data: distData, error: distError } = await supabase
      .from('distribution_records')
      .insert({
        revenue_record_id: plan.revenueId,
        total_amount: plan.totalAmount,
        human_share: plan.humanShare,
        ai_share: plan.aiShare,
        ratio_applied: ratio,
        employee_allocations: plan.employeeAllocations,
      })
      .select()
      .single();

    if (distError || !distData) {
      throw new Error(`Failed to create distribution record: ${distError?.message ?? 'unknown'}`);
    }

    distRecord = distData as Record<string, unknown>;
    const settlementContracts: SettlementContract[] = stakeholderAllocations.map((item, index) => ({
      contractId: `contract-${distRecord!.id as string}-${index + 1}`,
      stakeholderId: item.stakeholderId,
      termsJson: {
        policyId: allocationPolicy.policyId,
        stakeholderType: item.stakeholderType,
      },
    }));

    for (const contract of settlementContracts) {
      const { error: contractInsertError } = await supabase.from('settlement_contracts').insert({
        organization_id: orgId,
        distribution_record_id: distRecord!.id as string,
        stakeholder_type: contract.termsJson.stakeholderType,
        stakeholder_ref_id: contract.stakeholderId,
        terms_json: contract.termsJson,
        status: 'active',
      });
      if (contractInsertError) {
        throw new Error(`Failed to create settlement contract: ${contractInsertError.message}`);
      }
    }

    if (employeePayout > 0) {
      const { error: rpcError } = await supabase.rpc('apply_organization_credit_out', {
        p_organization_id: orgId,
        p_amount: employeePayout,
        p_reason: 'Distribution to AI employees',
        p_reference_type: 'distribution',
        p_reference_id: distRecord.id as string,
      });
      if (rpcError) {
        const msg = rpcError.message ?? '';
        throw new Error(
          msg.includes('insufficient')
            ? 'Insufficient organization Credit to execute distribution (AI employee payouts exceed treasury)'
            : msg,
        );
      }
    }

    // 3. Update wallet balances and create transactions for each employee
    for (const alloc of plan.employeeAllocations) {
      if (alloc.allocatedAmount <= 0) continue;

      const { data: walletData, error: walletError } = await supabase
        .from('wallets')
        .select('id, distributed_earnings')
        .eq('employee_id', alloc.employeeId)
        .single();

      if (walletError || !walletData) {
        continue;
      }

      const wallet = walletData as Record<string, unknown>;
      const newBalance = Number(wallet.distributed_earnings) + alloc.allocatedAmount;

      await supabase
        .from('wallets')
        .update({ distributed_earnings: newBalance })
        .eq('id', wallet.id as string);

      await supabase.from('wallet_transactions').insert({
        wallet_id: wallet.id as string,
        type: 'distribution',
        amount: alloc.allocatedAmount,
        reference: `distribution:${distRecord!.id}`,
      });
    }
  } catch (err) {
    if (distRecord?.id) {
      await supabase
        .from('settlement_contracts')
        .delete()
        .eq('distribution_record_id', distRecord.id as string);
      await supabase.from('distribution_records').delete().eq('id', distRecord.id as string);
    }
    throw err;
  }

  return {
    id: distRecord!.id as string,
    revenueRecordId: distRecord!.revenue_record_id as string,
    totalAmount: Number(distRecord!.total_amount),
    humanShare: Number(distRecord!.human_share),
    aiShare: Number(distRecord!.ai_share),
    ratioApplied: distRecord!.ratio_applied as DistributionRatio,
    employeeAllocations: distRecord!.employee_allocations as EmployeeAllocation[],
    stakeholderAllocations,
    allocationPolicy,
    settlementContracts: stakeholderAllocations.map((item, index) => ({
      contractId: `contract-${distRecord!.id as string}-${index + 1}`,
      stakeholderId: item.stakeholderId,
      termsJson: {
        policyId: allocationPolicy.policyId,
        stakeholderType: item.stakeholderType,
      },
    })),
    executedAt: new Date(distRecord!.executed_at as string),
  };
}

// ---- getWalletBalance ----

export async function getWalletBalance(employeeId: string): Promise<WalletBalance> {
  const supabase = await getWorkflowDbClientOrServer();
  const { data, error } = await supabase
    .from('wallets')
    .select('employee_id, pending_earnings, distributed_earnings, credit_balance')
    .eq('employee_id', employeeId)
    .single();

  if (error || !data) {
    throw new Error(`Failed to get wallet balance: ${error?.message ?? 'not found'}`);
  }

  const row = data as Record<string, unknown>;
  return {
    employeeId: row.employee_id as string,
    pendingEarnings: Number(row.pending_earnings),
    distributedEarnings: Number(row.distributed_earnings),
    creditBalance: Number(row.credit_balance ?? 0),
  };
}

// ---- getWalletTransactions ----

export async function getWalletTransactions(employeeId: string): Promise<WalletTransaction[]> {
  const supabase = await getWorkflowDbClientOrServer();
  // First find the wallet id for this employee
  const { data: walletData, error: walletError } = await supabase
    .from('wallets')
    .select('id')
    .eq('employee_id', employeeId)
    .single();

  if (walletError || !walletData) {
    throw new Error(`Failed to find wallet: ${walletError?.message ?? 'not found'}`);
  }

  const walletId = (walletData as Record<string, unknown>).id as string;

  const { data, error } = await supabase
    .from('wallet_transactions')
    .select('*')
    .eq('wallet_id', walletId);

  if (error) {
    throw new Error(`Failed to get wallet transactions: ${error.message}`);
  }

  return ((data ?? []) as Record<string, unknown>[]).map(mapWalletTransaction);
}
