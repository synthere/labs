/**
 * @file ShellNavSvgRoot.tsx
 * @brief 壳导航 SVG 统一根节点（stroke / viewBox / 无障碍）
 */
import type { ShellNavGlyphProps } from './types';

/** 默认线宽（viewBox 24）；侧栏图标改为更纤细的笔触，兼顾暗底清晰度 */
const DEFAULT_STROKE = 1.65;

export function ShellNavSvgRoot({ className, children, strokeWidth, ...rest }: ShellNavGlyphProps) {
  const sw = strokeWidth ?? DEFAULT_STROKE;
  return (
    <svg
      viewBox="0 0 24 24"
      width="1em"
      height="1em"
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      stroke="currentColor"
      strokeWidth={sw}
      strokeLinecap="round"
      strokeLinejoin="round"
      vectorEffect="non-scaling-stroke"
      shapeRendering="geometricPrecision"
      role="img"
      aria-hidden="true"
      className={className}
      {...rest}
    >
      {children}
    </svg>
  );
}
