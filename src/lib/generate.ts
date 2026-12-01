import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { StructuredClient, StructuredRequest } from "./ai";
import { ConfigError } from "./errors";
import { normalizeIdeas, normalizeRiffs } from "./normalize";
import { createNvidiaClient } from "./nvidia";
import { buildRiffPrompt, buildUserPrompt, RIFF_SYSTEM_PROMPT, SYSTEM_PROMPT } from "./prompt";
import {
  modelOutputSchema,
  riffOutputSchema,
  type GenerateInput,
  type Ideas,
  type RiffInput,
  type Riffs,
} from "./schema";

export { ConfigError } from "./errors";
export type { StructuredClient } from "./ai";

export const DEFAULT_MODEL = "claude-sonnet-5-5";

export function createClaudeClient(
  apiKey = process.env.ANTHROPIC_API_KEY,
  model = process.env.ANTHROPIC_MODEL || DEFAULT_MODEL,
): StructuredClient {
  if (!apiKey) {
    throw new ConfigError("ANTHROPIC_API_KEY is not set on the server.");
  }
  // Worst case (2 attempts x 25s) stays inside the route's 60s maxDuration.
  const client = new Anthropic({ apiKey, maxRetries: 1, timeout: 25_000 });

  return async <T,>(request: StructuredRequest<T>): Promise<T | null> => {
    const message = await client.messages.parse({
      model,
      max_tokens: request.maxTokens ?? 2048,
      temperature: request.temperature,
      system: request.system,
      messages: [{ role: "user", content: request.user }],
      output_config: { format: zodOutputFormat(request.schema) },
    });
    return (message.parsed_output as T | null | undefined) ?? null;
  };
}

/**
 * NVIDIA (Nemotron) is the default provider; Claude is used when only an
 * Anthropic key is configured.
 */
export function createDefaultClient(
  env: Readonly<Record<string, string | undefined>> = process.env,
): StructuredClient {
  if (env.NVIDIA_API_KEY) {
    return createNvidiaClient(env.NVIDIA_API_KEY, env.NVIDIA_MODEL || undefined);
  }
  if (env.ANTHROPIC_API_KEY) {
    return createClaudeClient(env.ANTHROPIC_API_KEY, env.ANTHROPIC_MODEL || DEFAULT_MODEL);
  }
  throw new ConfigError("No AI provider configured. Set NVIDIA_API_KEY or ANTHROPIC_API_KEY.");
}

export async function generateIdeas(input: GenerateInput, client: StructuredClient): Promise<Ideas> {
  const output = await client({
    name: "youtube_ideas",
    system: SYSTEM_PROMPT,
    user: buildUserPrompt(input),
    schema: modelOutputSchema,
    temperature: 0.7,
  });
  if (!output) {
    throw new Error("The model did not return usable JSON.");
  }
  return normalizeIdeas(output);
}

export async function generateRiffs(input: RiffInput, client: StructuredClient): Promise<Riffs> {
  const output = await client({
    name: "title_riffs",
    system: RIFF_SYSTEM_PROMPT,
    user: buildRiffPrompt(input),
    schema: riffOutputSchema,
    temperature: 0.9,
    maxTokens: 800,
  });
  if (!output) {
    throw new Error("The model did not return usable JSON.");
  }
  return normalizeRiffs(output, input.title);
}
