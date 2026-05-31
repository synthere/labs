import { NextResponse } from 'next/server';

export async function POST() {
  return NextResponse.json(
    {
      error:
        'This recruitment governance override endpoint has been retired. Autonomous staffing now flows through AI market registration, autonomous offers, staffing contracts, and organization-level governance events.',
      deprecated: true,
    },
    { status: 410 },
  );
}
