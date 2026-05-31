/**
 * @file channel-provider.ts
 * @brief 控制通道厂商抽象（入站验签等），与 A2A 正交
 */

import type { ChannelProviderId } from '@/types/channels';
import { verifyDiscordInteraction } from './discord-verify';

export type { ChannelProviderId };

export interface ChannelInboundVerifyContext {
  signature: string;
  timestamp: string;
  rawBody: string;
}

/**
 * Discord Interactions：Ed25519 + raw body + timestamp
 */
export function verifyDiscordInbound(
  publicKeyHex: string,
  ctx: ChannelInboundVerifyContext,
): boolean {
  return verifyDiscordInteraction(publicKeyHex, ctx.signature, ctx.timestamp, ctx.rawBody);
}
