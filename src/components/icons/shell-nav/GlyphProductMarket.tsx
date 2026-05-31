/**
 * @file GlyphProductMarket.tsx
 * @brief 壳导航：产品市场 — 更轻的等距产品盒
 */
import { ShellNavSvgRoot } from './ShellNavSvgRoot';
import type { ShellNavGlyphProps } from './types';

export function GlyphProductMarket(props: ShellNavGlyphProps) {
  return (
    <ShellNavSvgRoot {...props}>
      <path d="M12 5.75 18.25 9.2v7.4L12 20.05 5.75 16.6V9.2L12 5.75Z" />
      <path d="M12 5.75v6.65" />
      <path d="M5.75 9.2 12 12.4l6.25-3.2" />
    </ShellNavSvgRoot>
  );
}
