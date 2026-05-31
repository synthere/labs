/**
 * @file layout.tsx
 * @brief App Shell 区 Server layout：主内容区为 RSC 插槽，侧栏/顶栏在 AppShellFrame 客户端组件内
 */

import { AppSessionProvider } from '@/components/app-shell/app-session-provider';
import { LoadAppShellSession } from '@/lib/app-shell/load-app-shell-session';

import { AppShellFrame } from './app-shell-frame';

export const runtime = 'nodejs';

export default async function AppShellLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await LoadAppShellSession();

  return (
    <AppSessionProvider
      user={session.user}
      primaryOrganization={session.primaryOrganization}
    >
      <AppShellFrame>{children}</AppShellFrame>
    </AppSessionProvider>
  );
}
