/**
 * POST /api/payments/refund
 *
 * Refunds escrowed Credits to the payer. Amounts are internal Credits; flow is separate from
 * organization credit treasury — see docs/usage.md (Finance Notes).
 */
import { NextResponse } from 'next/server';
import { createSupabaseServer } from '@/lib/supabase/server';
import { PAYMENTS_AMOUNT_UNIT } from '@/app/api/payments/payments-constants';
import { refundFullEscrow } from '@/services/finance/payment-escrow';
type RefundBody = {
    contractId?: unknown;
    idempotencyKey?: unknown;
    memo?: unknown;
};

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

    const body = payload as RefundBody;
    const contractId = typeof body.contractId === 'string' ? body.contractId.trim() : '';
    if (!contractId) {
        return NextResponse.json({ error: '`contractId` is required' }, { status: 400 });
    }

    const idempotencyKey = typeof body.idempotencyKey === 'string' ? body.idempotencyKey : undefined;
    const memo = typeof body.memo === 'string' ? body.memo : undefined;

    const result = await refundFullEscrow({
        contractId,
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
        transactionId: result.transactionId,
        amountUnit: PAYMENTS_AMOUNT_UNIT,
    });
}
