// ============================================================
// Employee Credit Ledger (wallets.credit_balance)
// Requirements: 11.3, 11.4, 11.5
// ============================================================

import { getWorkflowDbClientOrServer } from '@/lib/supabase/workflow-db-context';

// ---- Types ----

export interface LedgerEntry {
  id: string;
  employeeId: string;
  type: 'issue' | 'charge';
  amount: number;
  reason: string;
  timestamp: Date;
  balanceAfter: number;
}

export interface ChargeResult {
  success: boolean;
  entryId?: string;
  error?: string;
}

// ---- Pure functions (exported for testability) ----

/**
 * Compute balance from a list of ledger entries.
 * Balance = sum of issue amounts - sum of charge amounts.
 */
export function computeBalance(entries: LedgerEntry[]): number {
  let balance = 0;
  for (const entry of entries) {
    if (entry.type === 'issue') {
      balance += entry.amount;
    } else {
      balance -= entry.amount;
    }
  }
  return balance;
}

/**
 * Check whether a charge of `amount` is possible given `currentBalance`.
 */
export function canCharge(currentBalance: number, amount: number): boolean {
  return currentBalance >= amount;
}

// ---- snake_case → camelCase mapper ----

function mapLedgerRow(row: Record<string, unknown>): LedgerEntry {
  return {
    id: row.id as string,
    employeeId: row.employee_id as string,
    type: row.type as 'issue' | 'charge',
    amount: Number(row.amount),
    reason: row.reason as string,
    timestamp: new Date(row.created_at as string),
    balanceAfter: Number(row.balance_after),
  };
}

// ---- issueCoins ----

export async function issueCoins(
  employeeId: string,
  amount: number,
  reason: string,
): Promise<LedgerEntry> {
  const supabase = await getWorkflowDbClientOrServer();
  if (!employeeId || employeeId.trim() === '') {
    throw new Error('Validation failed: employeeId is required');
  }
  if (typeof amount !== 'number' || amount <= 0) {
    throw new Error('Validation failed: amount must be a positive number');
  }
  if (!reason || reason.trim() === '') {
    throw new Error('Validation failed: reason is required');
  }

  const { data: wallet, error: walletError } = await supabase
    .from('wallets')
    .select('credit_balance')
    .eq('employee_id', employeeId)
    .single();

  if (walletError || !wallet) {
    throw new Error(
      `Failed to get wallet for employee "${employeeId}": ${walletError?.message ?? 'not found'}`,
    );
  }

  const currentBalance = Number((wallet as Record<string, unknown>).credit_balance);
  const newBalance = currentBalance + amount;

  const { data: entry, error: insertError } = await supabase
    .from('employee_credit_ledger')
    .insert({
      employee_id: employeeId,
      type: 'issue',
      amount,
      reason,
      balance_after: newBalance,
    })
    .select('*')
    .single();

  if (insertError || !entry) {
    throw new Error(`Failed to issue credit: ${insertError?.message ?? 'insert failed'}`);
  }

  const { error: updateError } = await supabase
    .from('wallets')
    .update({ credit_balance: newBalance })
    .eq('employee_id', employeeId);

  if (updateError) {
    throw new Error(`Failed to update wallet balance: ${updateError.message}`);
  }

  return mapLedgerRow(entry as Record<string, unknown>);
}

// ---- chargeCoins ----

export async function chargeCoins(
  employeeId: string,
  amount: number,
  serviceType: string,
): Promise<ChargeResult> {
  const supabase = await getWorkflowDbClientOrServer();
  if (!employeeId || employeeId.trim() === '') {
    throw new Error('Validation failed: employeeId is required');
  }
  if (typeof amount !== 'number' || amount <= 0) {
    throw new Error('Validation failed: amount must be a positive number');
  }
  if (!serviceType || serviceType.trim() === '') {
    throw new Error('Validation failed: serviceType is required');
  }

  const { data: wallet, error: walletError } = await supabase
    .from('wallets')
    .select('credit_balance')
    .eq('employee_id', employeeId)
    .single();

  if (walletError || !wallet) {
    throw new Error(
      `Failed to get wallet for employee "${employeeId}": ${walletError?.message ?? 'not found'}`,
    );
  }

  const currentBalance = Number((wallet as Record<string, unknown>).credit_balance);

  if (!canCharge(currentBalance, amount)) {
    return { success: false, error: 'Insufficient balance' };
  }

  const newBalance = currentBalance - amount;

  const { data: entry, error: insertError } = await supabase
    .from('employee_credit_ledger')
    .insert({
      employee_id: employeeId,
      type: 'charge',
      amount,
      reason: serviceType,
      balance_after: newBalance,
    })
    .select('*')
    .single();

  if (insertError || !entry) {
    throw new Error(`Failed to charge credit: ${insertError?.message ?? 'insert failed'}`);
  }

  const { error: updateError } = await supabase
    .from('wallets')
    .update({ credit_balance: newBalance })
    .eq('employee_id', employeeId);

  if (updateError) {
    throw new Error(`Failed to update wallet balance: ${updateError.message}`);
  }

  return {
    success: true,
    entryId: (entry as Record<string, unknown>).id as string,
  };
}

// ---- getBalance ----

export async function getBalance(employeeId: string): Promise<number> {
  const supabase = await getWorkflowDbClientOrServer();
  if (!employeeId || employeeId.trim() === '') {
    throw new Error('Validation failed: employeeId is required');
  }

  const { data: wallet, error } = await supabase
    .from('wallets')
    .select('credit_balance')
    .eq('employee_id', employeeId)
    .single();

  if (error || !wallet) {
    throw new Error(
      `Failed to get balance for employee "${employeeId}": ${error?.message ?? 'not found'}`,
    );
  }

  return Number((wallet as Record<string, unknown>).credit_balance);
}

// ---- getTransactionHistory ----

export async function getTransactionHistory(employeeId: string): Promise<LedgerEntry[]> {
  const supabase = await getWorkflowDbClientOrServer();
  if (!employeeId || employeeId.trim() === '') {
    throw new Error('Validation failed: employeeId is required');
  }

  const { data, error } = await supabase
    .from('employee_credit_ledger')
    .select('*')
    .eq('employee_id', employeeId);

  if (error) {
    throw new Error(`Failed to get transaction history: ${error.message}`);
  }

  return ((data ?? []) as Record<string, unknown>[]).map(mapLedgerRow);
}
