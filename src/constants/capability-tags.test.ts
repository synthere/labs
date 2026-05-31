import { describe, it, expect } from 'vitest';
import {
  findNonCanonicalTags,
  MAX_CAPABILITY_DESCRIPTORS,
  normalizeCapabilityDescriptors,
  readStoredCapabilityDescriptors,
  validateCanonicalTags,
} from './capability-tags';

describe('capability-tags', () => {
  it('findNonCanonicalTags flags unknown tags', () => {
    expect(findNonCanonicalTags(['writing', 'not-a-canonical'])).toEqual(['not-a-canonical']);
  });

  it('validateCanonicalTags strict rejects unknown tags', () => {
    const r = validateCanonicalTags(['writing', 'foo'], true);
    expect(r.ok).toBe(false);
    expect(r.warnings.length).toBeGreaterThan(0);
  });

  it('validateCanonicalTags non-strict warns but ok', () => {
    const r = validateCanonicalTags(['writing', 'foo'], false);
    expect(r.ok).toBe(true);
    expect(r.warnings.length).toBeGreaterThan(0);
  });

  it('normalizeCapabilityDescriptors trims, dedupes case-insensitively, and caps count', () => {
    const many = Array.from({ length: MAX_CAPABILITY_DESCRIPTORS + 5 }, (_, i) => `line-${i}`);
    expect(normalizeCapabilityDescriptors(many)).toHaveLength(MAX_CAPABILITY_DESCRIPTORS);
    expect(normalizeCapabilityDescriptors(['A', 'a'])).toEqual(['A']);
    expect(normalizeCapabilityDescriptors('foo\nbar')).toEqual(['foo', 'bar']);
  });

  it('readStoredCapabilityDescriptors parses json string and arrays', () => {
    expect(readStoredCapabilityDescriptors(['x', 'y'])).toEqual(['x', 'y']);
    expect(readStoredCapabilityDescriptors(JSON.stringify(['a', 'b']))).toEqual(['a', 'b']);
    expect(readStoredCapabilityDescriptors(undefined)).toEqual([]);
  });
});
