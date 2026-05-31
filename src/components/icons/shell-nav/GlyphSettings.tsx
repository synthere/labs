/**
 * @file GlyphSettings.tsx
 * @brief 壳导航：设置 — 更轻盈的三轨调节器
 */
import { ShellNavSvgRoot } from './ShellNavSvgRoot';
import type { ShellNavGlyphProps } from './types';

export function GlyphSettings(props: ShellNavGlyphProps) {
  return (
    <ShellNavSvgRoot {...props}>
      <path d="M6 7.75h5.2M14.8 7.75H18" />
      <circle cx="13" cy="7.75" r="1.75" />
      <path d="M6 12h2.7M11.1 12H18" />
      <circle cx="9.35" cy="12" r="1.75" />
      <path d="M6 16.25h7.2M16.1 16.25H18" />
      <circle cx="14.85" cy="16.25" r="1.75" />
    </ShellNavSvgRoot>
  );
}
