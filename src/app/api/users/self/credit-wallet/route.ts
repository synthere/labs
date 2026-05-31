import { NextResponse } from 'next/server';

import { createSupabaseServer } from '@/lib/supabase/server';
import { getUserPersonalCreditBalance } from '@/services/finance/finance';

export async function GET() {
  const supabase = await createSupabaseServer();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const balance = await getUserPersonalCreditBalance(user.id);
    return NextResponse.json({ creditBalance: balance });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
