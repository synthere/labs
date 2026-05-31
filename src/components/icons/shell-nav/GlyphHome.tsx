/**
 * @file GlyphHome.tsx
 * @brief 壳导航：回首页 — 更轻的门廊式住宅轮廓
 */
import { ShellNavSvgRoot } from './ShellNavSvgRoot';
import type { ShellNavGlyphProps } from './types';

export function GlyphHome(props: ShellNavGlyphProps) {
  return (
    <ShellNavSvgRoot {...props}>
      <path d="M4.75 10.85 12 5.2l7.25 5.65" />
      <path d="M7.15 9.9v7.95c0 .91.74 1.65 1.65 1.65h6.4c.91 0 1.65-.74 1.65-1.65V9.9" />
      <path d="M10.35 19.5v-4.15c0-.72.58-1.3 1.3-1.3h.7c.72 0 1.3.58 1.3 1.3v4.15" />
    </ShellNavSvgRoot>
  );
}
