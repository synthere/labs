/**
 * @file GlyphFallbackHelp.tsx
 * @brief 壳导航回退：帮助 — 圆与问号（原创几何）
 */
import { ShellNavSvgRoot } from './ShellNavSvgRoot';
import type { ShellNavGlyphProps } from './types';

export function GlyphFallbackHelp(props: ShellNavGlyphProps) {
  return (
    <ShellNavSvgRoot {...props}>
      <circle cx="12" cy="12" r="7.5" />
      <path d="M9.75 9.25c0-1.25 1-2.25 2.25-2.25s2.25 1 2.25 2.25c0 1.5-2.25 1.35-2.25 3.15" />
      <path d="M12 17.25v.01" />
    </ShellNavSvgRoot>
  );
}
