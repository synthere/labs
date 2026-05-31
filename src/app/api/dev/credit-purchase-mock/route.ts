import { randomUUID } from 'crypto';
import { NextResponse } from 'next/server';

import { createSupabaseServer } from '@/lib/supabase/server';
import { applyUserCreditPurchase } from '@/services/finance/finance';

const MAX_DEV_MOCK_AMOUNT = 10_000;

export async function POST(req: Request) {
  if (process.env.NODE_ENV !== 'development') {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  const supabase = await createSupabaseServer();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const rec = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  const amountRaw = rec.amount;
  const amount =
    typeof amountRaw === 'number' ? amountRaw : typeof amountRaw === 'string' ? Number(amountRaw) : NaN;

  if (!Number.isFinite(amount) || amount <= 0) {
    return NextResponse.json({ error: 'amount must be a positive number' }, { status: 400 });
  }
  if (amount > MAX_DEV_MOCK_AMOUNT) {
    return NextResponse.json(
      { error: `amount must be at most ${MAX_DEV_MOCK_AMOUNT} in development mock` },
      { status: 400 },
    );
  }

  try {
    const result = await applyUserCreditPurchase({
      userId: user.id,
      amount,
      idempotencyKey: randomUUID(),
      provider: 'dev_mock',
      externalRef: '',
      memo: 'Dev mock purchase',
    });
    return NextResponse.json({
      userBalanceAfter: result.userBalanceAfter,
      deduplicated: result.deduplicated,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
