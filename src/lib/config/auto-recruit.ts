/**
 * @file auto-recruit.ts
 * @brief Autonomous recruitment cooldown (dispatch-failure trigger), ms from env.
 */

const DEFAULT_COOLDOWN_MS = 600_000; // 10min

/**
 * Minimum interval between automatic recruitment attempts for the same execution task.
 * Env: NEXORA_AUTO_RECRUIT_COOLDOWN_MS (positive integer milliseconds).
 */
export function getAutoRecruitCooldownMs(): number {
  const raw = typeof process !== 'undefined' ? process.env.NEXORA_AUTO_RECRUIT_COOLDOWN_MS : undefined;
  if (typeof raw !== 'string' || raw.trim() === '') {
    return DEFAULT_COOLDOWN_MS;
  }
  const n = Number.parseInt(raw.trim(), 10);
  if (!Number.isFinite(n) || n <= 0) {
    return DEFAULT_COOLDOWN_MS;
  }
  return n;
}
