import * as z from "zod/v4";
import type { StructuredClient } from "./ai";
import { ConfigError, ProviderError } from "./errors";

export const NVIDIA_URL = "https://integrate.api.nvidia.com/v1/chat/completions";
/** Picked by scripts/eval-models.ts: most creative of the fast models (see docs/model-eval.md). */
export const DEFAULT_NVIDIA_MODEL = "nvidia/nemotron-3.5-lightning-30b-a3b";
const TIMEOUT_MS = 40_000;

const completionSchema = z.object({
  choices: z
    .array(z.object({ message: z.object({ content: z.string().nullable().optional() }) }))
    .min(1),
});

/** Pull the JSON object out of a reply, tolerating ```json fences or stray prose. */
export function extractJson(text: string): unknown {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
}

export function parseCompletion<T>(body: unknown, schema: z.ZodType<T>): T | null {
  const completion = completionSchema.safeParse(body);
  if (!completion.success) return null;
  const content = completion.data.choices[0]?.message.content ?? "";
  const output = schema.safeParse(extractJson(content));
  return output.success ? output.data : null;
}

export interface NvidiaOptions {
  /** Overrides the per-request temperature (used by evals to sweep settings). */
  temperature?: number;
  /** Model-specific extras, e.g. chat_template_kwargs or reasoning_effort. */
  extraBody?: Readonly<Record<string, unknown>>;
  timeoutMs?: number;
}

/**
 * Sensible per-model defaults. Nemotron's "thinking" adds seconds without
 * improving short creative copy, so it's off unless asked for.
 */
export function defaultNvidiaOptions(model: string, reasoningEffort?: string): NvidiaOptions {
  if (reasoningEffort) return { extraBody: { reasoning_effort: reasoningEffort } };
  if (model.startsWith("nvidia/nemotron")) {
    return { extraBody: { chat_template_kwargs: { enable_thinking: false } } };
  }
  return {};
}

export function createNvidiaClient(
  apiKey = process.env.NVIDIA_API_KEY,
  model = process.env.NVIDIA_MODEL || DEFAULT_NVIDIA_MODEL,
  fetchImpl: typeof fetch = fetch,
  options: NvidiaOptions = defaultNvidiaOptions(model, process.env.NVIDIA_REASONING_EFFORT || undefined),
): StructuredClient {
  if (!apiKey) {
    throw new ConfigError("NVIDIA_API_KEY is not set on the server.");
  }

  return async (request) => {
    const res = await fetchImpl(NVIDIA_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: request.system },
          { role: "user", content: request.user },
        ],
        temperature: options.temperature ?? request.temperature ?? 0.7,
        top_p: 0.95,
        max_tokens: request.maxTokens ?? 2048,
        stream: false,
        response_format: {
          type: "json_schema",
          json_schema: { name: request.name, schema: z.toJSONSchema(request.schema) },
        },
        ...options.extraBody,
      }),
      signal: AbortSignal.timeout(options.timeoutMs ?? TIMEOUT_MS),
    });

    if (!res.ok) {
      const detail = (await res.text().catch(() => "")).slice(0, 300);
      throw new ProviderError(`NVIDIA API returned ${res.status}: ${detail}`, res.status);
    }
    return parseCompletion(await res.json(), request.schema);
  };
}
