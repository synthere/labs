/**
 * @file with-local-sqlite-persistence.ts
 * @brief Proxy Supabase client: keep auth on real client; route from/rpc/storage to SQLite when DATA_PROVIDER=local.
 */

import type { SupabaseClient } from '@supabase/supabase-js';

import { isLocalSqlitePersistence } from '@/lib/data-provider';
import { createLocalStorageShim } from '@/infrastructure/db/sqlite/storage-shim';
import { sqliteFrom, sqliteRpc } from '@/infrastructure/db/sqlite/postgrest-shim';

const storageShim = createLocalStorageShim();

export function wrapSupabaseWithLocalPersistence<T extends SupabaseClient>(client: T): T {
  if (!isLocalSqlitePersistence()) {
    return client;
  }

  return new Proxy(client, {
    get(target, prop, receiver) {
      if (prop === 'from') {
        return (table: string) => sqliteFrom(table);
      }
      if (prop === 'rpc') {
        return (fn: string, params?: Record<string, unknown>, options?: unknown) => {
          void options;
          return sqliteRpc(fn, params);
        };
      }
      if (prop === 'storage') {
        return storageShim;
      }
      const value = Reflect.get(target, prop, receiver);
      if (typeof value === 'function') {
        return value.bind(target);
      }
      return value;
    },
  }) as T;
}
