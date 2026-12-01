/**
 * Best-effort fixed-window limiter kept in memory. On serverless each instance
 * has its own window, which is fine for a small internal tool: it stops a
 * runaway loop from burning the API budget, not a determined attacker.
 */
export interface RateLimiter {
  check(key: string, now?: number): { allowed: boolean; retryAfterSeconds: number };
}

const MAX_TRACKED_KEYS = 5000;

export function createRateLimiter(limit: number, windowMs: number): RateLimiter {
  const hits = new Map<string, { count: number; resetAt: number }>();

  function evict(now: number): void {
    for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
    // Still full of live keys (e.g. spoofed IPs): drop the oldest. Map keeps insertion order.
    while (hits.size >= MAX_TRACKED_KEYS) {
      const oldest = hits.keys().next().value;
      if (oldest === undefined) break;
      hits.delete(oldest);
    }
  }

  return {
    check(key, now = Date.now()) {
      const entry = hits.get(key);
      if (!entry || entry.resetAt <= now) {
        if (!entry && hits.size >= MAX_TRACKED_KEYS) evict(now);
        hits.set(key, { count: 1, resetAt: now + windowMs });
        return { allowed: true, retryAfterSeconds: 0 };
      }
      if (entry.count >= limit) {
        return { allowed: false, retryAfterSeconds: Math.ceil((entry.resetAt - now) / 1000) };
      }
      hits.set(key, { count: entry.count + 1, resetAt: entry.resetAt });
      return { allowed: true, retryAfterSeconds: 0 };
    },
  };
}

/** Allowed only if every limiter allows it (e.g. per-IP plus a global ceiling). */
export function combineLimiters(
  ...limiters: ReadonlyArray<{ limiter: RateLimiter; key?: string }>
): RateLimiter {
  return {
    check(key, now) {
      for (const { limiter, key: fixedKey } of limiters) {
        const result = limiter.check(fixedKey ?? key, now);
        if (!result.allowed) return result;
      }
      return { allowed: true, retryAfterSeconds: 0 };
    },
  };
}
