/**
 * @file utils.ts
 * @brief 浏览器语言检测与字典路径读取
 * @author npzhou
 * @date 2026-03-19
 */

type UnknownRecord = Record<string, unknown>;


export function GetMessageByPath(
  root: UnknownRecord,
  path: string
): string | string[] | UnknownRecord | undefined {
  const segments = path.split('.');
  let current: unknown = root;
  for (let i = 0; i < segments.length; i += 1) {
    const segment = segments[i];
    if (current === null || typeof current !== 'object') {
      return undefined;
    }
    current = (current as UnknownRecord)[segment];
  }
  if (typeof current === 'string' || Array.isArray(current)) {
    return current as string | string[];
  }
  if (current !== null && typeof current === 'object') {
    return current as UnknownRecord;
  }
  return undefined;
}

export function TString(
  root: UnknownRecord,
  path: string,
  fallback: string
): string {
  const val = GetMessageByPath(root, path);
  return typeof val === 'string' ? val : fallback;
}
