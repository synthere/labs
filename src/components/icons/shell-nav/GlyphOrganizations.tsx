/**
 * @file GlyphOrganizations.tsx
 * @brief 壳导航：组织 — 双体量建筑，视觉更稳更精致
 */
import { ShellNavSvgRoot } from './ShellNavSvgRoot';
import type { ShellNavGlyphProps } from './types';

export function GlyphOrganizations(props: ShellNavGlyphProps) {
  return (
    <ShellNavSvgRoot {...props}>
      <path d="M5.75 18.5h12.5" />
      <path d="M7.75 18.5v-7.9c0-.97.78-1.75 1.75-1.75h1.9c.97 0 1.75.78 1.75 1.75v7.9" />
      <path d="M13.6 18.5v-10.4c0-.97.78-1.75 1.75-1.75h1.4c.97 0 1.75.78 1.75 1.75v10.4" />
      <path d="M9.3 12.25h2.3" opacity="0.85" />
      <path d="M15.2 10.55h1.7" opacity="0.85" />
    </ShellNavSvgRoot>
  );
}
