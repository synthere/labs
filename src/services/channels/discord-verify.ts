/**
 * @file discord-verify.ts
 * @brief Discord Interactions API Ed25519 请求验签
 * @see https://discord.com/developers/docs/interactions/receiving-and-responding#security-and-authorization
 */

import nacl from 'tweetnacl';

/**
 * Verify X-Signature-Ed25519 against raw body + timestamp using application public key (hex).
 */
export function verifyDiscordInteraction(
  publicKeyHex: string,
  signatureHex: string,
  timestamp: string,
  rawBody: string,
): boolean {
  if (!publicKeyHex || !signatureHex || !timestamp) {
    return false;
  }
  try {
    const encoder = new TextEncoder();
    const message = encoder.encode(timestamp + rawBody);
    const sig = Buffer.from(signatureHex, 'hex');
    const pub = Buffer.from(publicKeyHex, 'hex');
    if (sig.length !== nacl.sign.signatureLength) {
      return false;
    }
    return nacl.sign.detached.verify(message, sig, pub);
  } catch {
    return false;
  }
}
