/**
 * OpenClaw 标识（由 capability_tags 决定，而不是由员工源类型决定）。
 *
 * 说明：
 * - openclaw 可能以 `openclaw`、`openclaw:<variant>`、`openclaw-<variant>` 或含 `openclaw` 子串形式出现。
 * - 这里做“宽松识别”，以保证接入初期不会因为 tag 细节不一致而漏掉候选。
 */
export function NormalizeCapabilityTag(tag: string): string {
  return tag.trim().toLowerCase();
}

export function IsOpenClawCapabilityTag(tag: string): boolean {
  const t = NormalizeCapabilityTag(tag);
  if (!t) return false;
  if (t === 'openclaw') return true;
  if (t.startsWith('openclaw:')) return true;
  if (t.startsWith('openclaw-')) return true;
  // 最后兜底：避免出现未知命名空间导致无法识别
  return t.includes('openclaw');
}

export function IsOpenClawByTags(tags: string[] | null | undefined): boolean {
  if (!Array.isArray(tags) || tags.length === 0) return false;
  return tags.some((t) => IsOpenClawCapabilityTag(t));
}

