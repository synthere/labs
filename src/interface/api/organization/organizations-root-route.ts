import { NextResponse } from 'next/server';

import { createOrganizationUseCase } from '@/application/organization/create-organization';
import { listFounderOrganizationsUseCase } from '@/application/organization/list-founder-organizations';
import { transferFounderCreditToOrganization } from '@/services/finance/finance';
import { createSupabaseServer } from '@/lib/supabase/server';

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
    const organizations = await listFounderOrganizationsUseCase({
      supabase,
      founderId: user.id,
    });
    return NextResponse.json({ organizations });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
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

  const body = (payload ?? {}) as Record<string, unknown>;
  const name = typeof body.name === 'string' ? body.name : '';
  const startupCreditsRaw = body.startupCredits;
  const startupCredits =
    typeof startupCreditsRaw === 'number'
      ? startupCreditsRaw
      : typeof startupCreditsRaw === 'string' && startupCreditsRaw.trim() !== ''
        ? Number(startupCreditsRaw)
        : 0;

  if (!Number.isFinite(startupCredits) || startupCredits < 0) {
    return NextResponse.json({ error: 'startupCredits must be a non-negative number' }, { status: 400 });
  }

  try {
    const organization = await createOrganizationUseCase({
      supabase,
      founderId: user.id,
      name,
      startupCredits,
    });

    if (startupCredits > 0) {
      try {
        await transferFounderCreditToOrganization({
          organizationId: organization.id,
          founderUserId: user.id,
          amount: startupCredits,
          reason: 'Organization startup credit',
        });
      } catch (error) {
        await supabase.from('organizations').delete().eq('id', organization.id).eq('founder_id', user.id);
        throw error;
      }
    }

    return NextResponse.json({ organization });
  } catch (error) {
    const rawMessage = error instanceof Error ? error.message : String(error);
    const message = rawMessage.toLowerCase().includes('insufficient user credit')
      ? `Insufficient personal credit to transfer ${startupCredits.toLocaleString()} startup credits to the new organization. Reduce the amount or top up your wallet.`
      : rawMessage;
    return NextResponse.json({ error: message, errorCode: 'CREATE_ORGANIZATION_FAILED' }, { status: 400 });
  }
}
