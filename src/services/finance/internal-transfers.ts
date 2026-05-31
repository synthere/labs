// ============================================================
// Internal Transfers (point-to-point) - MVP
// ============================================================

import { getWorkflowDbClientOrServer } from '@/lib/supabase/workflow-db-context';
import type { Party } from '@/types/party';
import { checkRateLimit } from '@/services/messaging/rate-limiter';

export interface TransferRequest {
    from: Party;
    to: Party;
    amount: number;
    actorUserId: string;
    idempotencyKey?: string;
    memo?: string;
}

export interface TransferResult {
    ok: boolean;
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

export async function transferCredit(input: TransferRequest): Promise<TransferResult> {
    try {
        assertValidParty(input.from);
        assertValidParty(input.to);
        assertValidAmount(input.amount);
        if (!input.actorUserId || input.actorUserId.trim() === '') {
            throw new Error('Validation failed: actorUserId is required');
        }

        // Velocity limit: reduce abuse during repeated retries.
        const rate = await checkRateLimit(`transfer:${input.actorUserId}`, 20, 60_000);
        if (!rate.allowed) {
            return { ok: false, error: `Rate limit exceeded. retryAfterMs=${rate.retryAfterMs}` };
        }

        if (input.idempotencyKey && input.idempotencyKey.trim() === '') {
            delete input.idempotencyKey;
        }

        const supabase = await getWorkflowDbClientOrServer();
        const { data, error } = await supabase.rpc('finance_transfer_atomic', {
            p_from_type: input.from.type,
            p_from_id: input.from.id,
            p_to_type: input.to.type,
            p_to_id: input.to.id,
            p_amount: input.amount,
            p_actor_user_id: input.actorUserId,
            p_idempotency_key: input.idempotencyKey ?? null,
            p_memo: input.memo ?? '',
        });

        if (error || !data) {
            return {
                ok: false,
                error: error?.message ?? 'transfer rpc failed',
            };
        }

        const payload = data as {
            ok?: boolean;
            error?: string;
            transactionId?: string;
        };

        if (!payload.ok) {
            return { ok: false, error: payload.error ?? 'Transfer failed' };
        }

        return { ok: true, transactionId: payload.transactionId };
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return { ok: false, error: message };
    }
}

