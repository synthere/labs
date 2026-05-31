'use client';

import type { SupabaseClient } from '@supabase/supabase-js';

import { createLocalBrowserAuthShim } from '@/lib/auth/local-mode/browser-auth-shim';
import { SqliteQueryBuilder } from '@/infrastructure/db/sqlite/sqlite-query-builder';

const PERSISTENCE_URL = '/api/local/persistence';

async function postPersistence(body: object): Promise<{
  data: unknown;
  error: { message: string; code?: string } | null;
  count?: number | null;
}> {
  const res = await fetch(PERSISTENCE_URL, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const err = json.error;
    const msg =
      typeof err === 'string'
        ? err
        : err && typeof err === 'object' && 'message' in err && typeof (err as { message: unknown }).message === 'string'
          ? (err as { message: string }).message
          : `HTTP ${res.status}`;
    return { data: null, error: { message: msg } };
  }
  return json as { data: unknown; error: { message: string; code?: string } | null; count?: number | null };
}

class RemoteSqliteFromBuilder extends SqliteQueryBuilder {
  protected runExecute(): Promise<{
    data: unknown;
    error: { message: string; code?: string } | null;
    count?: number | null;
  }> {
    return postPersistence({ kind: 'table', plan: this.toPlan() });
  }
}

function remoteSqliteFrom(table: string): RemoteSqliteFromBuilder {
  return new RemoteSqliteFromBuilder(table);
}

function createRemoteStorageShim() {
  return {
    from(bucket: string) {
      return {
        upload: async (
          objectPath: string,
          body: string | Blob | ArrayBuffer | Buffer,
          options?: { contentType?: string; upsert?: boolean },
        ) => {
          let bodyBase64: string;
          if (typeof body === 'string') {
            bodyBase64 = btoa(unescape(encodeURIComponent(body)));
          } else if (typeof Buffer !== 'undefined' && typeof Buffer.isBuffer === 'function' && Buffer.isBuffer(body)) {
            bodyBase64 = body.toString('base64');
          } else {
            const ab = body instanceof Blob ? await body.arrayBuffer() : (body as ArrayBuffer);
            const bytes = new Uint8Array(ab);
            let binary = '';
            for (let i = 0; i < bytes.byteLength; i++) {
              binary += String.fromCharCode(bytes[i]!);
            }
            bodyBase64 = btoa(binary);
          }
          return postPersistence({
            kind: 'storage',
            op: 'upload',
            bucket,
            path: objectPath,
            bodyBase64,
            options,
          }) as Promise<{ data: { path: string } | null; error: { message: string } | null }>;
        },
        download: async (objectPath: string) => {
          const res = await postPersistence({
            kind: 'storage',
            op: 'download',
            bucket,
            path: objectPath,
          });
          if (res.error) {
            return { data: null, error: res.error };
          }
          const payload = res.data as { bodyBase64?: string } | null;
          if (!payload?.bodyBase64) {
            return { data: null, error: { message: 'Empty download response' } };
          }
          const bin = atob(payload.bodyBase64);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) {
            bytes[i] = bin.charCodeAt(i);
          }
          return { data: new Blob([bytes]), error: null };
        },
        remove: async (paths: string[]) => {
          return postPersistence({
            kind: 'storage',
            op: 'remove',
            bucket,
            paths,
          }) as Promise<{ data: unknown; error: { message: string } | null }>;
        },
      };
    },
  };
}

/** Browser Supabase-shaped client for local mode (no Supabase network calls). */
export function createLocalModeBrowserClient(): SupabaseClient {
  return {
    auth: createLocalBrowserAuthShim(),
    from: (table: string) => remoteSqliteFrom(table),
    rpc: (fn: string, params?: Record<string, unknown>, options?: unknown) => {
      void options;
      return postPersistence({ kind: 'rpc', fn, params });
    },
    storage: createRemoteStorageShim(),
  } as unknown as SupabaseClient;
}
