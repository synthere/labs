/**
 * @file GlyphFallbackDoc.tsx
 * @brief 壳导航回退：通用页面 — 折角文档（原创几何）
 */
import { ShellNavSvgRoot } from './ShellNavSvgRoot';
import type { ShellNavGlyphProps } from './types';

export function GlyphFallbackDoc(props: ShellNavGlyphProps) {
  return (
    <ShellNavSvgRoot {...props}>
      <path d="M7 5h7l4 4v11a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z" />
      <path d="M14 5v4h4" />
      <path d="M9 12.5h6M9 15.5h4" />
    </ShellNavSvgRoot>
  );
}
