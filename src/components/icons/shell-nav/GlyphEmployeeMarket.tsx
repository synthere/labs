/**
 * @file GlyphEmployeeMarket.tsx
 * @brief 壳导航：人才市场 — 资料卡式的人才入口
 */
import { ShellNavSvgRoot } from './ShellNavSvgRoot';
import type { ShellNavGlyphProps } from './types';

export function GlyphEmployeeMarket(props: ShellNavGlyphProps) {
  return (
    <ShellNavSvgRoot {...props}>
      <rect x="5.25" y="6.25" width="13.5" height="11.5" rx="2.85" />
      <circle cx="10.25" cy="10.55" r="2.05" />
      <path d="M7.85 15.35c.4-1.43 1.63-2.35 3.02-2.35s2.62.92 3.02 2.35" />
      <path d="M15.35 10.15h1.95" opacity="0.9" />
      <path d="M15.35 13.2h1.35" opacity="0.78" />
    </ShellNavSvgRoot>
  );
}
