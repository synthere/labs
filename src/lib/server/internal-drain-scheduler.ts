/**
 * @file internal-drain-scheduler.ts
 * @brief Periodic in-process drain for next dev / next start (no external cron).
 */

import { runInternalDrainTick } from '@/application/worker/run-internal-drain-tick';

const GLOBAL_KEY = '__nexoraInternalDrainScheduler';

type GlobalWithScheduler = typeof globalThis & {
  [GLOBAL_KEY]?: { started: boolean };
};

function isDrainEnabled(): boolean {
  const raw = process.env.INTERNAL_DRAIN_ENABLED?.trim().toLowerCase();
  if (raw === 'false' || raw === '0' || raw === 'no') {
    return false;
  }
  return true;
}

function parseIntervalMs(): number {
  const raw = process.env.INTERNAL_DRAIN_INTERVAL_MS?.trim();
  if (!raw) {
    return 30_000;
  }
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 5_000) {
    return 30_000;
  }
  return Math.min(60 * 60_000, Math.floor(n));
}

/**
 * Starts a single setInterval that runs runInternalDrainTick on the Node server.
 * Idempotent: safe to call multiple times (HMR / dev).
 */
export function startInternalDrainScheduler(): void {
  if (process.env.NEXT_RUNTIME === 'edge') {
    return;
  }
  if (process.env.NEXT_PHASE === 'phase-production-build') {
    return;
  }
  if (!isDrainEnabled()) {
    return;
  }

  const g = globalThis as GlobalWithScheduler;
  if (g[GLOBAL_KEY]?.started) {
    return;
  }
  g[GLOBAL_KEY] = { started: true };

  const intervalMs = parseIntervalMs();
  const limit = 5;

  void runInternalDrainTick(limit).catch((error) => {
    console.error('[internal-drain-scheduler] initial tick failed:', error);
  });

  setInterval(() => {
    void runInternalDrainTick(limit).catch((error) => {
      console.error('[internal-drain-scheduler] tick failed:', error);
    });
  }, intervalMs);

  console.info(
    `[internal-drain-scheduler] started (interval=${intervalMs}ms, limit=${limit}). Set INTERNAL_DRAIN_ENABLED=false to disable.`,
  );
}
