import { NextResponse } from 'next/server';
import { listSelfRecruitmentOffersUseCase } from '@/application/market/list-self-recruitment-offers';
import { requireAuthenticatedPrincipal } from '@/interface/api/market/authenticated-principal';

export async function GET() {
  const access = await requireAuthenticatedPrincipal();
  if (access instanceof NextResponse) {
    return access;
  }

  try {
    const offers = await listSelfRecruitmentOffersUseCase({ userId: access.userId });
    return NextResponse.json({ offers });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
