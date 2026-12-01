import * as z from "zod/v4";
import { ConfigError, ProviderError } from "./errors";
import { buildUserPrompt, SYSTEM_PROMPT } from "./prompt";
import { modelOutputSchema, type GenerateInput, type ModelOutput } from "./schema";

export const NVIDIA_URL = "https://integrate.api.nvidia.com/v1/chat/completions";
export const DEFAULT_NVIDIA_MODEL = "nvidia/nemotron-3.5-bolt-e4b";
const TIMEOUT_MS = 40_000;

type IdeaModel = (input: GenerateInput) => Promise<ModelOutput | null>;

const OUTPUT_JSON_SCHEMA = z.toJSONSchema(modelOutputSchema);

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

export function parseCompletion(body: unknown): ModelOutput | null {
  const completion = completionSchema.safeParse(body);
  if (!completion.success) return null;
  const content = completion.data.choices[0]?.message.content ?? "";
  const output = modelOutputSchema.safeParse(extractJson(content));
  return output.success ? output.data : null;
}

export function createNvidiaModel(
  apiKey = process.env.NVIDIA_API_KEY,
  model = process.env.NVIDIA_MODEL || DEFAULT_NVIDIA_MODEL,
  fetchImpl: typeof fetch = fetch,
): IdeaModel {
  if (!apiKey) {
    throw new ConfigError("NVIDIA_API_KEY is not set on the server.");
  }

  return async (input) => {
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
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: buildUserPrompt(input) },
        ],
        temperature: 0.9,
        top_p: 0.95,
        max_tokens: 2048,
        stream: false,
        // Thinking adds latency and tokens; structured output keeps quality high enough.
        chat_template_kwargs: { enable_thinking: false },
        response_format: {
          type: "json_schema",
          json_schema: { name: "youtube_ideas", schema: OUTPUT_JSON_SCHEMA },
        },
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (!res.ok) {
      const detail = (await res.text().catch(() => "")).slice(0, 300);
      throw new ProviderError(`NVIDIA API returned ${res.status}: ${detail}`, res.status);
    }
    return parseCompletion(await res.json());
  };
}
