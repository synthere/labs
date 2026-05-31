/**
 * @file types.ts
 * @brief 壳导航自定义 SVG 字形 props / 组件类型
 */
import type { JSX, SVGProps } from 'react';

export type ShellNavGlyphProps = SVGProps<SVGSVGElement>;

export type ShellNavGlyph = (props: ShellNavGlyphProps) => JSX.Element;
