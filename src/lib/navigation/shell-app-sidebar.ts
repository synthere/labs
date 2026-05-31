/**
 * @file shell-app-sidebar.ts
 * @brief 应用壳侧栏：路径高亮与路由图标单一来源（供 AppShellFrame、PageHeader 复用）
 */
import {
  type ShellNavGlyph,
  GlyphEmployeeMarket,
  GlyphFallbackDoc,
  GlyphFallbackHelp,
  GlyphOrganizations,
  GlyphOverview,
  GlyphProductMarket,
  GlyphSettings,
} from '@/components/icons/shell-nav';

export type ShellAppSidebarEntry = {
  href: string;
  icon: ShellNavGlyph;
  /** 传给 useLanguage().t() 的文案路径 */
  labelKey: string;
  /** t() 的 fallback 英文字符串（可选） */
  labelFallback?: string;
};

/** 顺序与侧栏自上而下一致；匹配时按此顺序取第一个 isShellAppSidebarNavItemActive 为真的项 */
export const SHELL_APP_SIDEBAR_ENTRIES: ReadonlyArray<ShellAppSidebarEntry> = [
  { href: '/dashboard', icon: GlyphOverview, labelKey: 'dashboard.nav.overview' },
  {
    href: '/dashboard/organization',
    icon: GlyphOrganizations,
    labelKey: 'dashboard.nav.organization',
  },
  {
    href: '/capability-market/employees',
    icon: GlyphEmployeeMarket,
    labelKey: 'market.employees.title',
    labelFallback: 'AI Employee Market',
  },
  {
    href: '/product-market',
    icon: GlyphProductMarket,
    labelKey: 'market.product.title',
    labelFallback: 'Product Market',
  },
  { href: '/settings', icon: GlyphSettings, labelKey: 'dashboard.nav.settings', labelFallback: 'Settings' },
];

export function isShellAppSidebarNavItemActive(pathname: string, href: string): boolean {
  if (pathname === href) {
    return true;
  }
  if (href === '/dashboard/organization') {
    return (
      pathname === '/dashboard/organization' ||
      pathname === '/dashboard/organization/staffing' ||
      pathname.startsWith('/dashboard/organization/')
    );
  }
  if (href === '/capability-market/employees' && pathname.startsWith('/capability-market')) {
    return true;
  }
  if (href === '/product-market' && pathname.startsWith('/product-market')) {
    return true;
  }
  if (href === '/settings' && pathname.startsWith('/settings')) {
    return true;
  }
  return false;
}

/**
 * 与当前路径对应的侧栏入口图标；无命中时对 /dashboard 回退 Overview，对 /about 回退帮助图标，其余 FileText。
 */
export function resolveShellAppSidebarRouteIcon(pathname: string | null): ShellNavGlyph {
  if (pathname === null || pathname.length === 0) {
    return GlyphOverview;
  }
  for (const entry of SHELL_APP_SIDEBAR_ENTRIES) {
    if (isShellAppSidebarNavItemActive(pathname, entry.href)) {
      return entry.icon;
    }
  }
  if (pathname.startsWith('/about')) {
    return GlyphFallbackHelp;
  }
  if (pathname.startsWith('/dashboard')) {
    return GlyphOverview;
  }
  return GlyphFallbackDoc;
}
