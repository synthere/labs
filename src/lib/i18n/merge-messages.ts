/**
 * @file merge-messages.ts
 * @brief 深度合并文案树（zh shell + app 分块懒加载）
 */

import type { MessagesRoot } from './message-types';

export function deepMergeMessages(base: MessagesRoot, overlay: MessagesRoot): MessagesRoot {
  const result: MessagesRoot = { ...base };
  for (const key of Object.keys(overlay)) {
    const bVal = result[key];
    const oVal = overlay[key];
    if (
      oVal !== null &&
      typeof oVal === 'object' &&
      !Array.isArray(oVal) &&
      bVal !== null &&
      typeof bVal === 'object' &&
      !Array.isArray(bVal)
    ) {
      result[key] = deepMergeMessages(bVal as MessagesRoot, oVal as MessagesRoot) as unknown;
    } else {
      result[key] = oVal as unknown;
    }
  }
  return result;
}
