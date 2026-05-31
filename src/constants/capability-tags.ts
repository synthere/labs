/**
 * @file capability-tags.ts
 * @brief MVP canonical capability tags (subset of role-define.md §2.1).
 */

/** 允许出现在 capability_tags 中的规范标签（MVP 5~10 个） */
export const CANONICAL_CAPABILITY_TAGS = [
  'writing',
  'illustration',
  'data-analysis',
  'strategy',
  'social-media',
  'coordination',
  'coding',
  'mentoring',
  /** role-define §四 — 轻量核心角色（标签映射） */
  'exploration',
  'stewardship',
  'ethics',
] as const;

export type CanonicalCapabilityTag = (typeof CANONICAL_CAPABILITY_TAGS)[number];

const TAG_SET = new Set<string>(CANONICAL_CAPABILITY_TAGS);

/**
 * 返回非规范标签（用于创建/编辑员工时的提示或校验）。
 */
export function findNonCanonicalTags(tags: string[]): string[] {
  return tags.filter((t) => t.trim() !== '' && !TAG_SET.has(t.trim()));
}

/**
 * 若 strict 为 true，存在非规范标签时返回 false。
 */
export function validateCanonicalTags(tags: string[], strict: boolean): { ok: boolean; warnings: string[] } {
  const bad = findNonCanonicalTags(tags);
  if (bad.length === 0) {
    return { ok: true, warnings: [] };
  }
  const warnings = bad.map((t) => `Unknown capability tag (not in MVP canonical list): ${t}`);
  return { ok: !strict, warnings };
}

/** Max free-text descriptor lines per employee (abuse guard). */
export const MAX_CAPABILITY_DESCRIPTORS = 24;

/** Max characters per descriptor line. */
export const MAX_CAPABILITY_DESCRIPTOR_CHARS = 240;

/**
 * Normalize client-provided capability descriptors (JSON array and/or newline text).
 * Does not split on commas inside array elements (each string is one line of expertise).
 */
export function normalizeCapabilityDescriptors(value: unknown): string[] {
  const chunks: string[] = [];
  if (Array.isArray(value)) {
    for (const item of value) {
      if (typeof item !== 'string') {
        continue;
      }
      for (const line of item.split(/\r?\n/)) {
        const t = line.trim();
        if (t !== '') {
          chunks.push(t);
        }
      }
    }
  } else if (typeof value === 'string') {
    for (const line of value.split(/\r?\n/)) {
      const t = line.trim();
      if (t !== '') {
        chunks.push(t);
      }
    }
  }

  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of chunks) {
    const cut =
      raw.length > MAX_CAPABILITY_DESCRIPTOR_CHARS
        ? raw.slice(0, MAX_CAPABILITY_DESCRIPTOR_CHARS)
        : raw;
    const key = cut.toLowerCase();
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    out.push(cut);
    if (out.length >= MAX_CAPABILITY_DESCRIPTORS) {
      break;
    }
  }
  return out;
}

/** Read capability_descriptors from DB row (jsonb / JSON text / string[]). */
export function readStoredCapabilityDescriptors(value: unknown): string[] {
  if (Array.isArray(value)) {
    return normalizeCapabilityDescriptors(value);
  }
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value) as unknown;
      if (Array.isArray(parsed)) {
        return normalizeCapabilityDescriptors(parsed);
      }
    } catch {
      /* ignore */
    }
    return normalizeCapabilityDescriptors(value);
  }
  return [];
}
