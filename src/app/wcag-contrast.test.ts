import { describe, expect, it } from 'vitest';

function hexToRgb(hex: string): [number, number, number] {
  const normalized = hex.replace('#', '').trim();
  if (normalized.length !== 6) {
    throw new Error(`Invalid hex color: ${hex}`);
  }
  const r = Number.parseInt(normalized.slice(0, 2), 16);
  const g = Number.parseInt(normalized.slice(2, 4), 16);
  const b = Number.parseInt(normalized.slice(4, 6), 16);
  return [r, g, b];
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const srgb = [r, g, b].map((v) => v / 255);
  const linear = srgb.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrastRatio(foregroundHex: string, backgroundHex: string): number {
  const l1 = relativeLuminance(hexToRgb(foregroundHex));
  const l2 = relativeLuminance(hexToRgb(backgroundHex));
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

describe('WCAG contrast checks for Nexora tokens', () => {
  it('muted text meets AA contrast on dark surfaces (>= 4.5:1)', () => {
    const nbTextMuted = '#a1aab8';
    const nbBg = '#0f1722';
    const nbSurface = '#0a0a0a';

    expect(contrastRatio(nbTextMuted, nbBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(nbTextMuted, nbSurface)).toBeGreaterThanOrEqual(4.5);
  });

  it('focus color has >= 3:1 contrast against app background', () => {
    const nbFocus = '#3b82f6';
    const nbBg = '#0f1722';

    expect(contrastRatio(nbFocus, nbBg)).toBeGreaterThanOrEqual(3);
  });
});

