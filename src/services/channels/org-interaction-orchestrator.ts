/**
 * @file org-interaction-orchestrator.ts
 * @brief 将外部控制通道指令路由到组织数据（工作流查询、绑定等）
 */

import type { SupabaseClient } from "@supabase/supabase-js";

/** Discord Interaction (minimal fields) */
export interface DiscordInteractionPayload {
  type: number;
  id?: string;
  guild_id?: string;
  channel_id?: string;
  member?: { user?: { id?: string; username?: string } };
  user?: { id?: string; username?: string };
  data?: {
    name?: string;
    options?: Array<{ name: string; type: number; value?: string }>;
  };
}

export interface DiscordInteractionResponse {
  type: number;
  data?: {
    content: string;
    flags?: number;
  };
}

function discordUserId(payload: DiscordInteractionPayload): string | undefined {
  return payload.member?.user?.id ?? payload.user?.id;
}

const DISCORD_BIND_COMMANDS = new Set(["syntherelabs_bind", "nexora_bind"]);
const DISCORD_STATUS_COMMANDS = new Set(["syntherelabs_status", "nexora_status"]);

export async function handleDiscordInteraction(
  supabase: SupabaseClient,
  payload: DiscordInteractionPayload,
): Promise<DiscordInteractionResponse> {
  if (payload.type === 1) {
    return { type: 1 };
  }

  // APPLICATION_COMMAND = 2 (slash commands)
  if (payload.type !== 2) {
    return {
      type: 4,
      data: { content: "暂不支持该交互类型。", flags: 64 },
    };
  }

  const guildId = payload.guild_id;
  if (!guildId) {
    return {
      type: 4,
      data: {
        content: "请在服务器频道内使用此命令（不支持当前上下文的 DM 流程）。",
        flags: 64,
      },
    };
  }

  const name = payload.data?.name ?? "";
  const options = payload.data?.options ?? [];

  if (DISCORD_BIND_COMMANDS.has(name)) {
    return handleBind(supabase, guildId, payload, options);
  }
  if (DISCORD_STATUS_COMMANDS.has(name)) {
    return handleStatus(supabase, guildId, payload);
  }

  return {
    type: 4,
    data: { content: `未知命令: ${name}`, flags: 64 },
  };
}

async function handleBind(
  supabase: SupabaseClient,
  guildId: string,
  payload: DiscordInteractionPayload,
  options: Array<{ name: string; type: number; value?: string }>,
): Promise<DiscordInteractionResponse> {
  const codeOpt = options.find((o) => o.name === "code");
  const code = typeof codeOpt?.value === "string" ? codeOpt.value.trim().toUpperCase() : "";
  if (code === "") {
    return {
      type: 4,
      data: {
        content: "请提供绑定码：在 SynthereLabs 仪表盘 → 组织 → 生成 Discord 绑定码。",
        flags: 64,
      },
    };
  }

  const now = new Date().toISOString();
  const { data: row, error } = await supabase
    .from("channel_link_codes")
    .select("id, organization_id, expires_at, used_at")
    .eq("code", code)
    .maybeSingle();

  if (error || !row) {
    return { type: 4, data: { content: "绑定码无效或已过期。", flags: 64 } };
  }

  const rec = row as Record<string, unknown>;
  const expiresAt = new Date(String(rec.expires_at as string));
  if (usedAt(rec.used_at)) {
    return { type: 4, data: { content: "该绑定码已使用。", flags: 64 } };
  }
  if (expiresAt.getTime() < Date.now()) {
    return { type: 4, data: { content: "绑定码已过期，请在 SynthereLabs 重新生成。", flags: 64 } };
  }

  const orgId = (rec.organization_id as string) ?? "";
  const discordUser = discordUserId(payload);
  const meta = {
    boundVia: "discord_slash",
    discordUserId: discordUser ?? null,
  };

  const { data: existing, error: exErr } = await supabase
    .from("channel_installations")
    .select("id")
    .eq("provider", "discord")
    .eq("external_team_id", guildId)
    .eq("status", "active")
    .maybeSingle();

  if (exErr) {
    return { type: 4, data: { content: `绑定失败：${exErr.message}`, flags: 64 } };
  }

  if (existing) {
    const { error: updErr } = await supabase
      .from("channel_installations")
      .update({
        organization_id: orgId,
        metadata: meta,
        updated_at: now,
      })
      .eq("id", (existing as { id: string }).id);

    if (updErr) {
      return { type: 4, data: { content: `绑定失败：${updErr.message}`, flags: 64 } };
    }
  } else {
    const { error: insErr } = await supabase.from("channel_installations").insert({
      organization_id: orgId,
      provider: "discord",
      external_team_id: guildId,
      installed_by_user_id: null,
      status: "active",
      metadata: meta,
      updated_at: now,
    });

    if (insErr) {
      return { type: 4, data: { content: `绑定失败：${insErr.message}`, flags: 64 } };
    }
  }

  await supabase
    .from("channel_link_codes")
    .update({ used_at: now })
    .eq("id", rec.id as string);

  return {
    type: 4,
    data: {
      content: `✅ 已将本 Discord 服务器绑定到 SynthereLabs 组织（${orgId.slice(0, 8)}…）。可使用 /syntherelabs_status 查看工作流。`,
      flags: 64,
    },
  };
}

function usedAt(v: unknown): boolean {
  return v !== null && v !== undefined && String(v).length > 0;
}

async function handleStatus(
  supabase: SupabaseClient,
  guildId: string,
  payload: DiscordInteractionPayload,
): Promise<DiscordInteractionResponse> {
  void payload;
  const { data: inst, error } = await supabase
    .from("channel_installations")
    .select("organization_id")
    .eq("provider", "discord")
    .eq("external_team_id", guildId)
    .eq("status", "active")
    .maybeSingle();

  if (error || !inst) {
    return {
      type: 4,
      data: {
        content: "此服务器尚未绑定。请先在 SynthereLabs 生成绑定码，然后使用 /syntherelabs_bind。",
        flags: 64,
      },
    };
  }

  const orgId = (inst as Record<string, unknown>).organization_id as string;

  const { data: flows, error: wfErr } = await supabase
    .from("orchestration_graphs")
    .select("id, status, created_at")
    .eq("organization_id", orgId)
    .order("created_at", { ascending: false })
    .limit(10);

  if (wfErr) {
    return { type: 4, data: { content: `查询失败：${wfErr.message}`, flags: 64 } };
  }

  const rows = (flows ?? []) as Array<Record<string, unknown>>;
  if (rows.length === 0) {
    return {
      type: 4,
      data: {
        content: `组织已绑定，暂无工作流记录。`,
        flags: 64,
      },
    };
  }

  const lines = rows.map((w) => `- \`${String(w.id).slice(0, 8)}…\` — **${String(w.status)}**`);
  return {
    type: 4,
    data: {
      content: `**最近编排图（最多 10 条）**\n${lines.join("\n")}`,
      flags: 64,
    },
  };
}
