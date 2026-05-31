/**
 * @file route.ts
 * @brief Discord Interactions Webhook（PING、Slash Commands）
 */

import { NextResponse } from 'next/server';
import { createDiscordIntegrationSupabaseClient } from '@/lib/supabase/integration-clients';
import {
  handleDiscordInteraction,
  type DiscordInteractionPayload,
} from '@/services/channels/org-interaction-orchestrator';
import { verifyDiscordInbound } from '@/services/channels/channel-provider';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  const publicKey = process.env.DISCORD_PUBLIC_KEY;
  if (!publicKey) {
    return new Response('Discord not configured', { status: 503 });
  }

  const signature = req.headers.get('x-signature-ed25519') ?? '';
  const timestamp = req.headers.get('x-signature-timestamp') ?? '';
  const rawBody = await req.text();

  if (
    !verifyDiscordInbound(publicKey, {
      signature,
      timestamp,
      rawBody,
    })
  ) {
    return new Response('Invalid signature', { status: 401 });
  }

  let payload: DiscordInteractionPayload;
  try {
    payload = JSON.parse(rawBody) as DiscordInteractionPayload;
  } catch {
    return new Response('Bad JSON', { status: 400 });
  }

  let supabase;
  try {
    supabase = await createDiscordIntegrationSupabaseClient();
  } catch {
    return new Response('Server misconfigured', { status: 503 });
  }

  const out = await handleDiscordInteraction(supabase, payload);
  return NextResponse.json(out);
}
