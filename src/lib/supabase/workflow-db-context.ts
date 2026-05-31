/**
 * @file workflow-db-context.ts
 * @brief AsyncLocalStorage 中的 Supabase 客户端，供 workflow / content / 仓库默认工厂在无显式注入时复用同一身份（Cookie 用户或 worker mint JWT）。
 */

import { AsyncLocalStorage } from 'node:async_hooks';
import type { SupabaseClient } from '@supabase/supabase-js';
import { isLocalSqlitePersistence } from '@/lib/data-provider';
import { createLocalModePersistenceClient } from '@/lib/supabase/local-mode-persistence-client';
import { createSupabaseServer } from '@/lib/supabase/server';

const workflowDbStorage = new AsyncLocalStorage<SupabaseClient>();

/**
 * 在已存在上下文时复用客户端；否则回退到 `createSupabaseServer()`（需 Cookie）。
 * 注意：后台任务（setInterval / drain scheduler）必须先通过 runWithWorkflowDbClientAsync 注入客户端，
 * 否则 fallback 到 createSupabaseServer() 会因为没有请求上下文而调用 cookies() 失败。
 */
export async function getWorkflowDbClientOrServer(): Promise<SupabaseClient> {
  const existing = workflowDbStorage.getStore();
  if (existing) {
    return existing;
  }
  if (isLocalSqlitePersistence()) {
    return createLocalModePersistenceClient();
  }

  // 在非请求上下文（如 setInterval 后台任务）中，cookies() 不可用。
  // 尝试调用 createSupabaseServer()，如果失败则给出明确提示。
  try {
    return await createSupabaseServer();
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (msg.includes('cookies') || msg.includes('request scope')) {
      throw new Error(
        'getWorkflowDbClientOrServer: no AsyncLocalStorage context and cookies() unavailable. ' +
        'Wrap the call with runWithWorkflowDbClientAsync() to inject a Supabase client.',
      );
    }
    throw e;
  }
}

/**
 * 在异步链路中固定 DB 身份（例如内部 worker JWT 或已认证的 Route Handler 客户端）。
 */
export function runWithWorkflowDbClientAsync<T>(
  client: SupabaseClient,
  fn: () => Promise<T>,
): Promise<T> {
  return workflowDbStorage.run(client, () => fn());
}
