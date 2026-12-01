import Anthropic from "@anthropic-ai/sdk";
import type * as z from "zod/v4";
import type { StructuredClient } from "./ai";
import { ConfigError, isTimeoutError, ProviderError } from "./errors";
import { generateIdeas, generateRiffs } from "./generate";
import type { RateLimiter } from "./rate-limit";
import { generateSection, sectionInputSchema, type SectionInput, type SectionPatch } from "./section";
import {
  generateInputSchema,
  riffInputSchema,
  type ApiResponse,
  type GenerateInput,
  type Ideas,
  type RiffInput,
  type Riffs,
} from "./schema";

/** Real payloads are well under 1 KB; anything bigger is not from our form. */
export const MAX_BODY_BYTES = 4096;

interface HandlerDeps {
  getClient: () => StructuredClient;
  limiter: RateLimiter;
  logError?: (message: string, error: unknown) => void;
}

interface JsonHandlerConfig<I, O> extends HandlerDeps {
  input: z.ZodType<I>;
  run: (input: I, client: StructuredClient) => Promise<O>;
  label: string;
}

function json<T>(body: ApiResponse<T>, status: number, headers?: HeadersInit): Response {
  return Response.json(body, { status, headers });
}

function fail(error: string, status: number, headers?: HeadersInit): Response {
  return json({ success: false, data: null, error }, status, headers);
}

/**
 * Prefer headers the hosting platform sets itself (Vercel overwrites these),
 * and only fall back to the client-controllable x-forwarded-for.
 */
export function clientKey(request: Request): string {
  const platform =
    request.headers.get("x-vercel-forwarded-for") ?? request.headers.get("x-real-ip");
  const forwarded = request.headers.get("x-forwarded-for");
  const raw = platform ?? forwarded;
  return raw?.split(",")[0]?.trim() || "anonymous";
}

function describeUpstreamError(error: unknown): { message: string; status: number } {
  const status = error instanceof ProviderError ? error.status : undefined;
  if (error instanceof Anthropic.RateLimitError || status === 429) {
    return { message: "The AI service is busy. Try again in a moment.", status: 503 };
  }
  if (error instanceof Anthropic.APIConnectionTimeoutError || isTimeoutError(error)) {
    return { message: "The AI took too long to answer. Try again.", status: 504 };
  }
  if (
    error instanceof Anthropic.AuthenticationError ||
    error instanceof ConfigError ||
    status === 401 ||
    status === 403
  ) {
    return { message: "The service is not available right now.", status: 503 };
  }
  if (error instanceof Anthropic.APIError || error instanceof ProviderError) {
    return { message: "The AI service returned an error. Try again.", status: 502 };
  }
  return { message: "Something went wrong while writing your ideas. Try again.", status: 500 };
}

async function readJson(request: Request): Promise<{ ok: true; body: unknown } | { ok: false; res: Response }> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > MAX_BODY_BYTES) {
    return { ok: false, res: fail("Request is too large.", 413) };
  }
  const text = await request.text();
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) {
    return { ok: false, res: fail("Request is too large.", 413) };
  }
  try {
    return { ok: true, body: JSON.parse(text) };
  } catch {
    return { ok: false, res: fail("Request body must be JSON.", 400) };
  }
}

/**
 * Framework-free POST handler: rate limit → size-capped JSON → zod → run →
 * { success, data, error }. Shared by every AI route so they behave the same.
 */
export function createJsonHandler<I, O>({
  input,
  run,
  label,
  getClient,
  limiter,
  logError = () => {},
}: JsonHandlerConfig<I, O>) {
  return async function handle(request: Request): Promise<Response> {
    const limit = limiter.check(clientKey(request));
    if (!limit.allowed) {
      return fail(
        `Too many requests. Try again in ${limit.retryAfterSeconds}s.`,
        429,
        { "Retry-After": String(limit.retryAfterSeconds) },
      );
    }

    const read = await readJson(request);
    if (!read.ok) return read.res;

    const parsed = input.safeParse(read.body);
    if (!parsed.success) {
      return fail(parsed.error.issues[0]?.message ?? "Invalid input.", 400);
    }

    try {
      const data = await run(parsed.data, getClient());
      return json<O>({ success: true, data, error: null }, 200);
    } catch (error: unknown) {
      logError(`${label} failed`, error);
      const { message, status } = describeUpstreamError(error);
      return fail(message, status);
    }
  };
}

export function createGenerateHandler(deps: HandlerDeps) {
  return createJsonHandler<GenerateInput, Ideas>({
    ...deps,
    input: generateInputSchema,
    run: generateIdeas,
    label: "Idea generation",
  });
}

export function createRiffHandler(deps: HandlerDeps) {
  return createJsonHandler<RiffInput, Riffs>({
    ...deps,
    input: riffInputSchema,
    run: generateRiffs,
    label: "Title riff",
  });
}

export function createSectionHandler(deps: HandlerDeps) {
  return createJsonHandler<SectionInput, SectionPatch>({
    ...deps,
    input: sectionInputSchema,
    run: generateSection,
    label: "Section re-roll",
  });
}
