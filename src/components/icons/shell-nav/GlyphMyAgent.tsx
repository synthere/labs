/**
 * @file GlyphMyAgent.tsx
 * @brief 壳导航：我的代理 — 外环与中心节点（原创几何）
 */
import { ShellNavSvgRoot } from './ShellNavSvgRoot';
import type { ShellNavGlyphProps } from './types';

export function GlyphMyAgent(props: ShellNavGlyphProps) {
  return (
    <ShellNavSvgRoot {...props}>
      <circle cx="12" cy="12" r="7.25" />
      <circle cx="12" cy="12" r="2.25" />
      <path d="M12 4.75v2.5M12 16.75v2.5M4.75 12h2.5M16.75 12h2.5" />
    </ShellNavSvgRoot>
  );
}
