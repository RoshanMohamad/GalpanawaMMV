import "server-only";

/**
 * Per-IP login throttle (in memory, per server process). Account lockout in the DB is the main defence;
 * this stops one address hammering many usernames. Single VM deployment, so in-memory is enough.
 */
const WINDOW_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 20;
const attempts = new Map<string, { count: number; resetAt: number }>();

export function checkLoginRate(ip: string): { allowed: boolean; retryAfterMinutes: number } {
  const now = Date.now();
  const entry = attempts.get(ip);
  if (!entry || entry.resetAt <= now) {
    attempts.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return { allowed: true, retryAfterMinutes: 0 };
  }
  entry.count++;
  if (entry.count > MAX_ATTEMPTS) {
    return { allowed: false, retryAfterMinutes: Math.ceil((entry.resetAt - now) / 60000) };
  }
  return { allowed: true, retryAfterMinutes: 0 };
}

/** Account lockout policy (shown on Users & Roles). */
export const LOCKOUT = { maxFailures: 5, minutes: 15 } as const;
