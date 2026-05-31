/**
 * @file GlyphOverview.tsx
 * @brief 壳导航：总览 — 更柔和的非对称数据面板
 */
import { ShellNavSvgRoot } from './ShellNavSvgRoot';
import type { ShellNavGlyphProps } from './types';

export function GlyphOverview(props: ShellNavGlyphProps) {
  return (
    <ShellNavSvgRoot {...props}>
      <rect x="4.75" y="5.25" width="5.5" height="13.5" rx="2.1" />
      <rect x="12" y="5.25" width="7.25" height="5.4" rx="2" />
      <rect x="12" y="12.35" width="7.25" height="6.4" rx="2" />
    </ShellNavSvgRoot>
  );
}
