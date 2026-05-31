/**
 * @file instrumentation.ts
 * @brief Next.js server hook: start in-process internal drain loop (see internal-drain-scheduler).
 */

export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { startInternalDrainScheduler } = await import('@/lib/server/internal-drain-scheduler');
    startInternalDrainScheduler();
  }
}
