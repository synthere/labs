/**
 * @file channels.ts
 * @brief 控制通道（Discord 等）类型
 */

export type ChannelProviderId = 'discord' | 'slack' | 'telegram';

export interface ChannelInstallationRow {
  id: string;
  organizationId: string;
  provider: ChannelProviderId;
  externalTeamId: string;
  defaultChannelId: string | null;
  installedByUserId: string | null;
  status: 'active' | 'revoked';
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}
