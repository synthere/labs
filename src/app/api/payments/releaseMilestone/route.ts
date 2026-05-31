/**
 * POST /api/payments/releaseMilestone
 *
 * Releases escrowed Credits to the payee. Contract amounts are in internal Credits.
 * Separate from organization credit treasury — see docs/usage.md (Finance Notes).
 */
import { NextResponse } from 'next/server';
import { createSupabaseServer } from '@/lib/supabase/server';
import { PAYMENTS_AMOUNT_UNIT } from '@/app/api/payments/payments-constants';
import { releaseMilestone } from '@/services/finance/payment-escrow';
type ReleaseMilestoneBody = {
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

    const body = payload as ReleaseMilestoneBody;

    const contractId = typeof body.contractId === 'string' ? body.contractId.trim() : '';
    if (!contractId) {
        return NextResponse.json({ error: '`contractId` is required' }, { status: 400 });
    }

    const idempotencyKey = typeof body.idempotencyKey === 'string' ? body.idempotencyKey : undefined;
    const memo = typeof body.memo === 'string' ? body.memo : undefined;

    const result = await releaseMilestone({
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
