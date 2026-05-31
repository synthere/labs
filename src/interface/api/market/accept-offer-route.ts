import { NextResponse } from 'next/server';

const SESSION_ACCEPT_DISABLED =
  'Session-based acceptance is disabled. Use POST /api/market/agent/offers/[offerId]/accept with Authorization: Bearer <NEXORA_MARKET_API_KEY>.';

/**
 * @deprecated Use POST /api/market/agent/offers/[offerId]/accept with Market API Key only.
 */
export async function POST() {
  return NextResponse.json({ error: SESSION_ACCEPT_DISABLED }, { status: 403 });
}
