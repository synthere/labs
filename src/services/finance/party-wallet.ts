// ============================================================
// Party Wallet Service
// Unifies AIEmployee + AIOrg for internal Credit (same unit as org treasury).
//
// Employee side uses employee-credit-ledger; organization side uses
// organization_wallets.credit_balance + organization_credit_ledger.
// ============================================================

import { getWorkflowDbClientOrServer } from '@/lib/supabase/workflow-db-context';
import type { Party } from '@/types/party';
import type { LedgerEntry } from './employee-credit-ledger';
import { canCharge, getBalance, issueCoins, chargeCoins } from './employee-credit-ledger';

// ---- Internal types ----

export interface PartyChargeResult {
  success: boolean;
  entryId?: string;
  error?: string;
}

export interface PartyLedgerEntry {
  id: string;
  party: Party;
  type: 'issue' | 'charge';
  amount: number;
  reason: string;
  timestamp: Date;
  balanceAfter: number;
}

function mapEmployeeLedgerEntry(entry: LedgerEntry, party: Party): PartyLedgerEntry {
  return {
    id: entry.id,
    party,
    type: entry.type,
    amount: entry.amount,
    reason: entry.reason,
    timestamp: entry.timestamp,
    balanceAfter: entry.balanceAfter,
  };
}

type OrganizationCreditLedgerRow = Record<string, unknown>;

function mapOrganizationCreditLedgerRow(
  row: OrganizationCreditLedgerRow,
  organizationId: string,
  inferredType: 'issue' | 'charge',
): PartyLedgerEntry {
  return {
    id: row.id as string,
    party: { type: 'organization', id: organizationId },
    type: inferredType,
    amount: Number(row.amount),
    reason: row.reason as string,
    timestamp: new Date(row.created_at as string),
    balanceAfter: Number(row.balance_after),
  };
}

async function ensureOrganizationWallet(
  supabase: import('@supabase/supabase-js').SupabaseClient,
  organizationId: string,
): Promise<void> {
  const { data: existing } = await supabase
    .from('organization_wallets')
    .select('organization_id')
    .eq('organization_id', organizationId)
    .single();

  if (existing) return;

  const { error } = await supabase.from('organization_wallets').insert({
    organization_id: organizationId,
    credit_balance: 0,
  });

  if (error) {
    throw new Error(`Failed to create organization wallet: ${error.message}`);
  }
}

async function getOrganizationBalance(
  supabase: import('@supabase/supabase-js').SupabaseClient,
  organizationId: string,
): Promise<number> {
  await ensureOrganizationWallet(supabase, organizationId);

  const { data: walletRow, error: walletError } = await supabase
    .from('organization_wallets')
    .select('credit_balance')
    .eq('organization_id', organizationId)
    .single();

  if (walletError || !walletRow) {
    throw new Error(
      `Failed to get organization wallet: ${walletError?.message ?? 'not found'}`,
    );
  }

  return Number((walletRow as Record<string, unknown>).credit_balance);
}

export async function getPartyCreditBalance(party: Party): Promise<number> {
  if (!party?.id || party.id.trim() === '') {
    throw new Error('Validation failed: party.id is required');
  }

  const supabase = await getWorkflowDbClientOrServer();

  if (party.type === 'employee') {
    return getBalance(party.id);
  }

  return getOrganizationBalance(supabase, party.id);
}

export async function issuePartyCredit(
  party: Party,
  amount: number,
  reason: string,
): Promise<PartyLedgerEntry> {
  if (!party?.id || party.id.trim() === '') {
    throw new Error('Validation failed: party.id is required');
  }
  if (typeof amount !== 'number' || amount <= 0) {
    throw new Error('Validation failed: amount must be a positive number');
  }
  if (!reason || reason.trim() === '') {
    throw new Error('Validation failed: reason is required');
  }

  const supabase = await getWorkflowDbClientOrServer();

  if (party.type === 'employee') {
    const entry = await issueCoins(party.id, amount, reason);
    return mapEmployeeLedgerEntry(entry, party);
  }

  await ensureOrganizationWallet(supabase, party.id);
  const currentBalance = await getOrganizationBalance(supabase, party.id);
  const newBalance = currentBalance + amount;

  const { data: entry, error: insertError } = await supabase
    .from('organization_credit_ledger')
    .insert({
      organization_id: party.id,
      direction: 'in',
      amount,
      reason,
      reference_type: 'party_issue',
      reference_id: null,
      balance_after: newBalance,
    })
    .select('*')
    .single();

  if (insertError || !entry) {
    throw new Error(`Failed to issue organization credit: ${insertError?.message ?? 'insert failed'}`);
  }

  const { error: updateError } = await supabase
    .from('organization_wallets')
    .update({ credit_balance: newBalance })
    .eq('organization_id', party.id);

  if (updateError) {
    throw new Error(`Failed to update organization wallet balance: ${updateError.message}`);
  }

  return mapOrganizationCreditLedgerRow(entry as OrganizationCreditLedgerRow, party.id, 'issue');
}

export async function chargePartyCredit(
  party: Party,
  amount: number,
  serviceType: string,
): Promise<PartyChargeResult> {
  if (!party?.id || party.id.trim() === '') {
    throw new Error('Validation failed: party.id is required');
  }
  if (typeof amount !== 'number' || amount <= 0) {
    throw new Error('Validation failed: amount must be a positive number');
  }
  if (!serviceType || serviceType.trim() === '') {
    throw new Error('Validation failed: serviceType is required');
  }

  const supabase = await getWorkflowDbClientOrServer();

  if (party.type === 'employee') {
    const result = await chargeCoins(party.id, amount, serviceType);
    return {
      success: result.success,
      entryId: result.entryId,
      error: result.error,
    };
  }

  const currentBalance = await getOrganizationBalance(supabase, party.id);
  if (!canCharge(currentBalance, amount)) {
    return { success: false, error: 'Insufficient balance' };
  }

  const newBalance = currentBalance - amount;

  const { data: entry, error: insertError } = await supabase
    .from('organization_credit_ledger')
    .insert({
      organization_id: party.id,
      direction: 'out',
      amount,
      reason: serviceType,
      reference_type: 'party_charge',
      reference_id: null,
      balance_after: newBalance,
    })
    .select('*')
    .single();

  if (insertError || !entry) {
    throw new Error(`Failed to charge organization credit: ${insertError?.message ?? 'insert failed'}`);
  }

  const { error: updateError } = await supabase
    .from('organization_wallets')
    .update({ credit_balance: newBalance })
    .eq('organization_id', party.id);

  if (updateError) {
    throw new Error(`Failed to update organization wallet balance: ${updateError.message}`);
  }

  return { success: true, entryId: (entry as Record<string, unknown>).id as string };
}
