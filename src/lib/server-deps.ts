import { createDefaultClient, type StructuredClient } from "./generate";
import { combineLimiters, createRateLimiter } from "./rate-limit";

let client: StructuredClient | null = null;

/** Shared by every AI route so they use one client and one budget. */
export const serverDeps = {
  getClient: (): StructuredClient => (client ??= createDefaultClient()),
  limiter: combineLimiters(
    { limiter: createRateLimiter(20, 60_000) },
    // Global backstop per instance, in case per-IP keys are spoofed.
    { limiter: createRateLimiter(100, 60_000), key: "global" },
  ),
  logError: (message: string, error: unknown) => console.error(`[api] ${message}`, error),
};
