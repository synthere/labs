/**
 * POST /api/payments/lockEscrow
 *
 * Locks Credits from payer into escrow for a single-milestone contract. Amounts are internal Credits.
 * This path is separate from organization Credit treasury (revenue_records / organization_credit_ledger).
 *
 * Success JSON includes `amountUnit: "credit"` for client clarity.
 */
import { NextResponse } from 'next/server';
import { createSupabaseServer } from '@/lib/supabase/server';
import type { Party } from '@/types/party';
import { PAYMENTS_AMOUNT_UNIT } from '@/app/api/payments/payments-constants';
import { lockEscrow } from '@/services/finance/payment-escrow';
type LockEscrowBody = {
    payer?: unknown;
    payee?: unknown;
    amount?: unknown;
    idempotencyKey?: unknown;
    memo?: unknown;
};

function isParty(value: unknown): value is Party {
    if (!value || typeof value !== 'object') return false;
    const v = value as Record<string, unknown>;
    const type = v.type;
    const id = v.id;
    return (
        (type === 'employee' || type === 'organization') &&
        typeof id === 'string' &&
        id.trim() !== ''
    );
}

function isAmount(value: unknown): value is number {
    return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

export async function POST(req: Request) {
    const supabase = await createSupabaseServer();

    const {
        data: { user },
        error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    let payload: unknown;
    try {
        payload = await req.json();
    } catch {
        return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }

    const body = payload as LockEscrowBody;
    if (!isParty(body.payer)) {
        return NextResponse.json({ error: '`payer` must be Party' }, { status: 400 });
    }
    if (!isParty(body.payee)) {
        return NextResponse.json({ error: '`payee` must be Party' }, { status: 400 });
    }
    if (!isAmount(body.amount)) {
        return NextResponse.json(
            {
                error: '`amount` must be a positive number (unit: Credits)',
                amountUnit: PAYMENTS_AMOUNT_UNIT,
            },
            { status: 400 },
        );
    }
    const idempotencyKey = typeof body.idempotencyKey === 'string' ? body.idempotencyKey : undefined;
    const memo = typeof body.memo === 'string' ? body.memo : undefined;

    const result = await lockEscrow({
        payer: body.payer,
        payee: body.payee,
        amount: body.amount,
        actorUserId: user.id,
        idempotencyKey,
        memo,
    });

    if (!result.ok) {
        const status = result.error === 'Insufficient balance' ? 402 : 409;
        return NextResponse.json(
            { ok: false, error: result.error, amountUnit: PAYMENTS_AMOUNT_UNIT },
            { status },
        );
    }

    return NextResponse.json({
        ok: true,
        contractId: result.contractId,
        escrowAccountId: result.escrowAccountId,
        transactionId: result.transactionId,
        amountUnit: PAYMENTS_AMOUNT_UNIT,
    });
}
