// ============================================================
// Escrow Payment Contract (MVP single milestone)
// lockEscrow -> releaseMilestone -> completed
// ============================================================
//
// Units: all monetary fields are internal Credits (same numeric convention as revenue_records /
// organization_credit_ledger), not fiat.
//
// Scope: payment_contracts + ledger_entries (escrow party). Lock/release/refund RPCs move the
// payer/payee Party **credit_balance** on wallets / organization_wallets (same field name for both).
// That balance is separate from the revenue-trigger path that appends organization_credit_ledger
// rows for imports; escrow does not call apply_organization_credit_out.
// ============================================================

import { getWorkflowDbClientOrServer } from '@/lib/supabase/workflow-db-context';
import type { Party } from '@/types/party';
import { checkRateLimit } from '@/services/messaging/rate-limiter';

export interface LockEscrowRequest {
    payer: Party;
    payee: Party;
    /** Locked amount in internal Credits. */
    amount: number;
    actorUserId: string;
    idempotencyKey?: string;
    memo?: string;
}

export interface LockEscrowResult {
    ok: boolean;
    contractId?: string;
    escrowAccountId?: string;
    transactionId?: string;
    error?: string;
}

export interface ReleaseMilestoneRequest {
    contractId: string;
    actorUserId: string;
    idempotencyKey?: string;
    memo?: string;
}

export interface ReleaseMilestoneResult {
    ok: boolean;
    contractId?: string;
    transactionId?: string;
    error?: string;
}

export interface RefundRequest {
    contractId: string;
    actorUserId: string;
    idempotencyKey?: string;
    memo?: string;
}

export interface RefundResult {
    ok: boolean;
    contractId?: string;
    transactionId?: string;
    error?: string;
}

function assertValidParty(party: Party | null | undefined): void {
    if (!party || (party.type !== 'employee' && party.type !== 'organization')) {
        throw new Error('Validation failed: party must be employee|organization');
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

function assertValidContractId(contractId: string): void {
    if (!contractId || contractId.trim() === '') {
        throw new Error('Validation failed: contractId is required');
    }
}

export async function lockEscrow(input: LockEscrowRequest): Promise<LockEscrowResult> {
    try {
        assertValidParty(input.payer);
        assertValidParty(input.payee);
        assertValidAmount(input.amount);
        if (!input.actorUserId || input.actorUserId.trim() === '') {
            return { ok: false, error: 'Validation failed: actorUserId is required' };
        }

        const rate = await checkRateLimit(`escrow_lock:${input.actorUserId}`, 20, 60_000);
        if (!rate.allowed) {
            return { ok: false, error: `Rate limit exceeded. retryAfterMs=${rate.retryAfterMs}` };
        }

        if (input.payer.id === input.payee.id && input.payer.type === input.payee.type) {
            return { ok: false, error: 'payer and payee must be different' };
        }

        const supabase = await getWorkflowDbClientOrServer();
        const { data, error } = await supabase.rpc('finance_lock_escrow_atomic', {
            p_payer_type: input.payer.type,
            p_payer_id: input.payer.id,
            p_payee_type: input.payee.type,
            p_payee_id: input.payee.id,
            p_amount: input.amount,
            p_actor_user_id: input.actorUserId,
            p_idempotency_key: input.idempotencyKey ?? null,
            p_memo: input.memo ?? '',
        });
        if (error || !data) {
            return { ok: false, error: error?.message ?? 'lock escrow rpc failed' };
        }
        const payload = data as {
            ok?: boolean;
            error?: string;
            contractId?: string;
            escrowAccountId?: string;
            transactionId?: string;
        };
        if (!payload.ok) {
            return { ok: false, error: payload.error ?? 'Escrow lock failed' };
        }
        return {
            ok: true,
            contractId: payload.contractId,
            escrowAccountId: payload.escrowAccountId,
            transactionId: payload.transactionId,
        };
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return { ok: false, error: message };
    }
}

export async function releaseMilestone(
    input: ReleaseMilestoneRequest,
): Promise<ReleaseMilestoneResult> {
    try {
        assertValidContractId(input.contractId);
        if (!input.actorUserId || input.actorUserId.trim() === '') {
            return { ok: false, error: 'Validation failed: actorUserId is required' };
        }

        const rate = await checkRateLimit(`escrow_release:${input.actorUserId}`, 20, 60_000);
        if (!rate.allowed) {
            return { ok: false, error: `Rate limit exceeded. retryAfterMs=${rate.retryAfterMs}` };
        }

        const supabase = await getWorkflowDbClientOrServer();
        const { data, error } = await supabase.rpc('finance_release_milestone_atomic', {
            p_contract_id: input.contractId,
            p_actor_user_id: input.actorUserId,
            p_idempotency_key: input.idempotencyKey ?? null,
            p_memo: input.memo ?? '',
        });
        if (error || !data) {
            return { ok: false, error: error?.message ?? 'release milestone rpc failed' };
        }
        const payload = data as {
            ok?: boolean;
            error?: string;
            contractId?: string;
            transactionId?: string;
        };
        if (!payload.ok) {
            return { ok: false, error: payload.error ?? 'Release failed' };
        }
        return {
            ok: true,
            contractId: payload.contractId ?? input.contractId,
            transactionId: payload.transactionId,
        };
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return { ok: false, error: message };
    }
}

export async function refundFullEscrow(
    input: RefundRequest,
): Promise<RefundResult> {
    try {
        assertValidContractId(input.contractId);
        if (!input.actorUserId || input.actorUserId.trim() === '') {
            return { ok: false, error: 'Validation failed: actorUserId is required' };
        }

        const supabase = await getWorkflowDbClientOrServer();

        const rate = await checkRateLimit(`escrow_refund:${input.actorUserId}`, 20, 60_000);
        if (!rate.allowed) {
            return { ok: false, error: `Rate limit exceeded. retryAfterMs=${rate.retryAfterMs}` };
        }
        const { data, error } = await supabase.rpc('finance_refund_escrow_atomic', {
            p_contract_id: input.contractId,
            p_actor_user_id: input.actorUserId,
            p_idempotency_key: input.idempotencyKey ?? null,
            p_memo: input.memo ?? '',
        });
        if (error || !data) {
            return { ok: false, error: error?.message ?? 'refund escrow rpc failed' };
        }
        const payload = data as {
            ok?: boolean;
            error?: string;
            contractId?: string;
            transactionId?: string;
        };
        if (!payload.ok) {
            return { ok: false, error: payload.error ?? 'Refund failed' };
        }
        return {
            ok: true,
            contractId: payload.contractId ?? input.contractId,
            transactionId: payload.transactionId,
        };
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return { ok: false, error: message };
    }
}

