/**
 * @file primary-action-link-classes.ts
 * @brief 与 Button `primary` 视觉一致的 Link/类按钮片段，供全站 CTA 复用（深黑底、无装饰边框）。
 */

/** 与 `Button` primary 对齐：深黑填充、白字、悬停略亮、焦点环（非描边）。 */
export const PRIMARY_ACTION_LINK_BASE =
  'border-0 bg-[#060608] text-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 focus-visible:ring-offset-2 focus-visible:ring-offset-nb-app-bg transition-colors duration-200 ease-[var(--ease-standard)]';

/** 与 `Button` secondary 对齐：深黑底、无描边、悬停略亮。 */
export const SECONDARY_GHOST_LINK_BASE =
  'border-0 bg-[#060608] text-nb-text hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 focus-visible:ring-offset-2 focus-visible:ring-offset-nb-app-bg transition-colors duration-200 ease-[var(--ease-standard)]';
