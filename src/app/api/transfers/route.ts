import { NextResponse } from 'next/server';
import { createSupabaseServer } from '@/lib/supabase/server';
import type { Party } from '@/types/party';
import { transferCredit } from '@/services/finance/internal-transfers';

type TransferBody = {
    from?: unknown;
    to?: unknown;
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

    const body = payload as TransferBody;

    if (!isParty(body.from)) {
        return NextResponse.json({ error: '`from` must be Party' }, { status: 400 });
    }
    if (!isParty(body.to)) {
        return NextResponse.json({ error: '`to` must be Party' }, { status: 400 });
    }
    if (!isAmount(body.amount)) {
        return NextResponse.json({ error: '`amount` must be a positive number' }, { status: 400 });
    }

    const idempotencyKey = typeof body.idempotencyKey === 'string' ? body.idempotencyKey : undefined;
    const memo = typeof body.memo === 'string' ? body.memo : undefined;

    const result = await transferCredit({
        from: body.from,
        to: body.to,
        amount: body.amount,
        actorUserId: user.id,
        idempotencyKey,
        memo,
    });

    if (!result.ok) {
        const status = result.error === 'Insufficient balance' ? 402 : 409;
        return NextResponse.json({ ok: false, error: result.error }, { status });
    }

    return NextResponse.json({ ok: true, transactionId: result.transactionId });
}

