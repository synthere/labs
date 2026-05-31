import { NextResponse } from 'next/server';

import { createSupabaseServer } from '@/lib/supabase/server';
import { recordOrganizationCreditSpend } from '@/services/finance/finance';

type RouteContext = { params: Promise<{ organizationId: string }> };

export async function POST(req: Request, context: RouteContext) {
  const supabase = await createSupabaseServer();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { organizationId } = await context.params;

  const { data: org, error: orgErr } = await supabase
    .from('organizations')
    .select('id')
    .eq('id', organizationId)
    .eq('founder_id', user.id)
    .maybeSingle();

  if (orgErr || !org) {
    return NextResponse.json({ error: 'Organization not found or access denied' }, { status: 403 });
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
  const reason = typeof rec.reason === 'string' ? rec.reason.trim() : '';

  if (!Number.isFinite(amount) || amount <= 0) {
    return NextResponse.json({ error: 'amount must be a positive number' }, { status: 400 });
  }
  if (reason.length === 0) {
    return NextResponse.json({ error: 'reason is required' }, { status: 400 });
  }

  try {
    const result = await recordOrganizationCreditSpend({
      organizationId,
      amount,
      reason,
    });
    return NextResponse.json({
      organizationBalanceAfter: result.organizationBalanceAfter,
      userBalanceAfter: result.userBalanceAfter,
      /** @deprecated use organizationBalanceAfter */
      balanceAfter: result.organizationBalanceAfter,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const lower = message.toLowerCase();
    const status =
      lower.includes('insufficient') || lower.includes('amount must') || lower.includes('validation')
        ? 400
        : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
