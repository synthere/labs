// ============================================================
// Double-entry Ledger (append-only MVP)
// ============================================================
// Amounts use the same internal Credit numeric convention as revenue / escrow payment_contracts.
// Escrow movements use party_type 'escrow'; this ledger is not the organization_credit_ledger
// (org treasury single-entry path).
// ============================================================

import { getWorkflowDbClientOrServer } from '@/lib/supabase/workflow-db-context';

export type LedgerPartyType = 'employee' | 'organization' | 'escrow';
export type LedgerSide = 'debit' | 'credit';

export interface LedgerParty {
    type: LedgerPartyType;
    id: string;
}

export interface LedgerEntryInput {
    party: LedgerParty;
    side: LedgerSide;
    amount: number;
    reason: string;
}

export interface AppendLedgerTransactionInput {
    operationType?: string;
    idempotencyKey?: string;
    memo?: string;
    entries: LedgerEntryInput[];
}

export interface LedgerTransactionRow {
    id: string;
    operation_type: string;
    idempotency_key: string | null;
    memo: string;
    created_at: Date;
}

function assertValidParty(party: LedgerParty): void {
    if (!party || (party.type !== 'employee' && party.type !== 'organization' && party.type !== 'escrow')) {
        throw new Error('Validation failed: party.type is invalid');
    }
    if (!party.id || party.id.trim() === '') {
        throw new Error('Validation failed: party.id is required');
    }
}

function assertValidAmount(amount: number): void {
    if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) {
        throw new Error('Validation failed: amount must be a positive finite number');
    }
}

function validateDoubleEntryBalance(entries: LedgerEntryInput[]): void {
    let debitTotal = 0;
    let creditTotal = 0;
    for (const e of entries) {
        if (e.side === 'debit') debitTotal += e.amount;
        if (e.side === 'credit') creditTotal += e.amount;
    }

    // Numeric rounding tolerance for NUMERIC(18,2) style amounts.
    const eps = 1e-9;
    if (Math.abs(debitTotal - creditTotal) > eps) {
        throw new Error(`Validation failed: debitTotal(${debitTotal}) != creditTotal(${creditTotal})`);
    }
}

export async function computePartyBalanceFromLedgerEntries(party: LedgerParty): Promise<number> {
    if (!party) {
        throw new Error('Validation failed: party is required');
    }

    const supabase = await getWorkflowDbClientOrServer();
    assertValidParty(party);

    const { data, error } = await supabase
        .from('ledger_entries')
        .select('side, amount')
        .eq('party_type', party.type)
        .eq('party_id', party.id);

    if (error) {
        throw new Error(`Failed to compute party balance: ${error.message}`);
    }

    const rows = (data ?? []) as Array<Record<string, unknown>>;
    let balance = 0;
    for (const row of rows) {
        const side = row.side as LedgerSide;
        const amount = Number(row.amount);
        if (side === 'credit') balance += amount;
        else balance -= amount;
    }
    return balance;
}

export async function appendLedgerTransaction(input: AppendLedgerTransactionInput): Promise<string> {
    if (!input || !Array.isArray(input.entries) || input.entries.length === 0) {
        throw new Error('Validation failed: entries is required');
    }

    const operationType = (input.operationType ?? 'transfer').trim() || 'transfer';
    const memo = input.memo ?? '';

    for (const e of input.entries) {
        assertValidParty(e.party);
        assertValidAmount(e.amount);
        if (!e.reason || e.reason.trim() === '') {
            throw new Error('Validation failed: reason is required');
        }
    }

    validateDoubleEntryBalance(input.entries);

    const supabase = await getWorkflowDbClientOrServer();

    const { data: txData, error: txError } = await supabase
        .from('ledger_transactions')
        .insert({
            operation_type: operationType,
            idempotency_key: input.idempotencyKey ?? null,
            memo,
        })
        .select()
        .single();

    if (txError || !txData) {
        throw new Error(`Failed to create ledger transaction: ${txError?.message ?? 'insert failed'}`);
    }

    const transactionId = (txData as Record<string, unknown>).id as string;

    const entriesPayload = input.entries.map((e, idx) => ({
        transaction_id: transactionId,
        entry_index: idx,
        party_type: e.party.type,
        party_id: e.party.id,
        side: e.side,
        amount: e.amount,
        reason: e.reason,
    }));

    const { error: entriesError } = await supabase.from('ledger_entries').insert(entriesPayload);
    if (entriesError) {
        // Best-effort: if entries insert fails, the transaction row may remain.
        // Later we can add a status field + compensating cleanup.
        throw new Error(`Failed to append ledger entries: ${entriesError.message}`);
    }

    return transactionId;
}

