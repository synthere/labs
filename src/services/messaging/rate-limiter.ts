// ============================================================
// Distributed rate limiter (DB-backed) with in-memory fallback
// ============================================================

import { getWorkflowDbClientOrServer } from '@/lib/supabase/workflow-db-context';

type TimestampMs = number;
const buckets = new Map<string, TimestampMs[]>();

function pruneOld(timestamps: TimestampMs[], windowMs: number, nowMs: number): TimestampMs[] {
    const cutoff = nowMs - windowMs;
    return timestamps.filter((t) => t >= cutoff);
}

function checkRateLimitInMemory(
    key: string,
    maxActions: number,
    windowMs: number,
): { allowed: boolean; retryAfterMs: number } {
    const nowMs = Date.now();
    const existing = buckets.get(key) ?? [];
    const pruned = pruneOld(existing, windowMs, nowMs);

    if (pruned.length >= maxActions) {
        const oldest = pruned.length > 0 ? pruned[0] : nowMs;
        const retryAfterMs = Math.max(0, oldest + windowMs - nowMs);
        buckets.set(key, pruned);
        return { allowed: false, retryAfterMs };
    }

    pruned.push(nowMs);
    buckets.set(key, pruned);
    return { allowed: true, retryAfterMs: 0 };
}

export async function checkRateLimit(
    key: string,
    maxActions: number,
    windowMs: number,
): Promise<{ allowed: boolean; retryAfterMs: number }> {
    try {
        const supabase = await getWorkflowDbClientOrServer();
        const { data, error } = await supabase.rpc('consume_rate_limit', {
            p_key: key,
            p_max_actions: maxActions,
            p_window_ms: windowMs,
        });

        if (error || !data) {
            return checkRateLimitInMemory(key, maxActions, windowMs);
        }

        const payload = data as { allowed?: unknown; retryAfterMs?: unknown };
        return {
            allowed: payload.allowed === true,
            retryAfterMs:
                typeof payload.retryAfterMs === 'number' && Number.isFinite(payload.retryAfterMs)
                    ? payload.retryAfterMs
                    : 0,
        };
    } catch {
        // Fallback keeps service available when RPC/migration is missing.
        return checkRateLimitInMemory(key, maxActions, windowMs);
    }
}

