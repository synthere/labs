/**
 * @file format-credits.ts
 * @brief Display helper for internal Credit amounts (not fiat currency).
 */

export function formatCreditsAmount(n: number, localeTag: string, creditUnit: string): string {
  return `${Number(n).toLocaleString(localeTag)} ${creditUnit}`;
}
