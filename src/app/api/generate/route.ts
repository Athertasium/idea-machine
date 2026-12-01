import { createDefaultModel, type IdeaModel } from "@/lib/generate";
import { createGenerateHandler } from "@/lib/handler";
import { combineLimiters, createRateLimiter } from "@/lib/rate-limit";

export const maxDuration = 60;

let model: IdeaModel | null = null;

const handler = createGenerateHandler({
  getModel: () => (model ??= createDefaultModel()),
  limiter: combineLimiters(
    { limiter: createRateLimiter(10, 60_000) },
    // Global backstop per instance, in case per-IP keys are spoofed.
    { limiter: createRateLimiter(60, 60_000), key: "global" },
  ),
  logError: (message, error) => console.error(`[api/generate] ${message}`, error),
});

export async function POST(request: Request): Promise<Response> {
  return handler(request);
}
