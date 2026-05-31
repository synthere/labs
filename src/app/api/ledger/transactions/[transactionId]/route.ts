import { NextResponse } from 'next/server';
import { createSupabaseServer } from '@/lib/supabase/server';

export async function GET(
    _req: Request,
    { params }: { params: Promise<{ transactionId?: string }> },
) {
    const supabase = await createSupabaseServer();

    const {
        data: { user },
        error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { transactionId: rawTransactionId } = await params;
    const transactionId = rawTransactionId?.trim() ?? '';
    if (!transactionId) {
        return NextResponse.json({ error: '`transactionId` is required' }, { status: 400 });
    }

    const { data: txRow, error: txError } = await supabase
        .from('ledger_transactions')
        .select('*')
        .eq('id', transactionId)
        .single();

    if (txError || !txRow) {
        return NextResponse.json(
            { error: txError?.message ?? 'Transaction not found' },
            { status: 404 },
        );
    }

    const { data: entriesRow, error: entriesError } = await supabase
        .from('ledger_entries')
        .select('*')
        .eq('transaction_id', transactionId)
        .order('entry_index', { ascending: true });

    if (entriesError) {
        return NextResponse.json({ error: entriesError.message }, { status: 500 });
    }

    return NextResponse.json({
        ok: true,
        transaction: txRow,
        entries: entriesRow ?? [],
    });
}

