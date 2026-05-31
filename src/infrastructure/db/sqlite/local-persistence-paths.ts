/**
 * @file local-persistence-paths.ts
 * @brief Default paths for local SQLite DB and storage shim (server-only; under project ./data).
 */

import path from 'node:path';

function getDefaultLocalDataDir(): string {
  return path.join(process.cwd(), 'data');
}

export function getLocalDbPath(): string {
  return process.env.LOCAL_DB_PATH?.trim() || path.join(getDefaultLocalDataDir(), 'local.db');
}

export function getLocalStorageRoot(): string {
  return process.env.LOCAL_STORAGE_ROOT?.trim() || path.join(getDefaultLocalDataDir(), 'local-storage');
}
