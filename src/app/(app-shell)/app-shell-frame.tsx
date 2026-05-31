/**
 * @file app-shell-frame.tsx
 * @brief 仪表盘/市场区客户端壳：侧栏、顶栏与主内容插槽（children 由 Server layout 传入）
 */
"use client";
import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { GlyphHome } from "@/components/icons/shell-nav";
import { useAppSession } from "@/components/app-shell/app-session-provider";
import { useLanguage } from "@/lib/i18n/language-context";
import {
  isShellAppSidebarNavItemActive,
  SHELL_APP_SIDEBAR_ENTRIES,
} from "@/lib/navigation/shell-app-sidebar";
function SynthereLabsSidebarMark() {
  return (
    <span className="relative flex h-9 w-9 items-center justify-center">
      <Image
        src="/brand-icon.svg?v=30"
        alt="SynthereLabs"
        width={24}
        height={24}
        className="h-6 w-6"
        priority
        unoptimized
      />
    </span>
  );
}
export function AppShellFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { t } = useLanguage();
  const { user } = useAppSession();
  const avatarUrl = user?.avatarUrl ?? null;
  const avatarInitial = user?.avatarInitial ?? "U";
  const navItems = SHELL_APP_SIDEBAR_ENTRIES.map((entry) => ({
    href: entry.href,
    icon: entry.icon,
    label:
      entry.labelFallback !== undefined
        ? t(entry.labelKey, entry.labelFallback)
        : t(entry.labelKey),
  }));
  const homeLabel = "Home";
  return (
    <div className="flex h-screen overflow-hidden bg-nb-app-bg text-nb-text">
      <aside className="flex w-[76px] shrink-0 flex-col items-center border-r border-nb-sidebar-edge bg-nb-sidebar py-4 text-nb-text">
        <Link
          href="/"
          className="mb-6 rounded-3xl p-1 transition-transform duration-200 hover:scale-[1.02]"
          aria-label={t("brand.name")}
          title={t("brand.name")}
        >
          <SynthereLabsSidebarMark />
        </Link>

        <nav
          className="flex flex-1 flex-col items-center gap-2"
          aria-label="Dashboard sidebar navigation"
        >
          {navItems.map((item) => {
            const active = isShellAppSidebarNavItemActive(pathname, item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex h-12 w-12 items-center justify-center rounded-lg transition-all duration-200 ${active ? "bg-nb-sidebar-item-active text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]" : "text-nb-text-muted hover:bg-nb-sidebar-item-active hover:text-white hover:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]"}`}
                title={item.label}
                aria-label={item.label}
                aria-current={active ? "page" : undefined}
              >
                <Icon className="h-6 w-6 shrink-0" />
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto flex w-full flex-col items-center px-2 pt-4">
          <div className="mb-3 h-px w-10 bg-nb-border-subtle" />

          <Link
            href="/"
            className="group relative flex h-12 w-12 items-center justify-center rounded-2xl text-nb-text-muted transition-all duration-200 hover:bg-nb-sidebar-item-active hover:text-white hover:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]"
            title={homeLabel}
            aria-label={homeLabel}
          >
            <GlyphHome className="h-6 w-6 shrink-0" />
          </Link>

          <div className="mt-3 flex h-11 w-11 items-center justify-center overflow-hidden rounded-full border border-white/8 bg-white/[0.03] shadow-[0_6px_18px_rgba(15,23,42,0.28)]">
            {avatarUrl ? (
              <Image
                src={avatarUrl}
                alt="User avatar"
                width={44}
                height={44}
                className="h-full w-full object-cover"
                unoptimized
              />
            ) : (
              <span className="text-xs font-semibold text-nb-text">{avatarInitial}</span>
            )}
          </div>
        </div>
      </aside>

      <main className="flex min-w-0 flex-1 flex-col overflow-y-auto">
        <div className="flex-1 px-4 pb-8 pt-4 md:px-6 md:pt-4">{children}</div>
      </main>
    </div>
  );
}
