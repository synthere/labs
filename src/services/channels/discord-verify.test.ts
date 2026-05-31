/**
 * @file discord-verify.test.ts
 */

import { describe, it, expect } from 'vitest';
import nacl from 'tweetnacl';
import { verifyDiscordInteraction } from './discord-verify';

describe('verifyDiscordInteraction', () => {
  it('returns true for a valid Ed25519 detached signature', () => {
    const keyPair = nacl.sign.keyPair();
    const rawBody = '{"type":1}';
    const timestamp = '1234567890';
    const message = new TextEncoder().encode(timestamp + rawBody);
    const sig = nacl.sign.detached(message, keyPair.secretKey);
    const pubHex = Buffer.from(keyPair.publicKey).toString('hex');
    const sigHex = Buffer.from(sig).toString('hex');
    expect(verifyDiscordInteraction(pubHex, sigHex, timestamp, rawBody)).toBe(true);
  });

  it('returns false when body is tampered', () => {
    const keyPair = nacl.sign.keyPair();
    const rawBody = '{"type":1}';
    const timestamp = '1234567890';
    const message = new TextEncoder().encode(timestamp + rawBody);
    const sig = nacl.sign.detached(message, keyPair.secretKey);
    const pubHex = Buffer.from(keyPair.publicKey).toString('hex');
    const sigHex = Buffer.from(sig).toString('hex');
    expect(verifyDiscordInteraction(pubHex, sigHex, timestamp, '{"type":2}')).toBe(false);
  });

  it('returns false for empty headers', () => {
    expect(verifyDiscordInteraction('abc', '', '1', '{}')).toBe(false);
  });
});
