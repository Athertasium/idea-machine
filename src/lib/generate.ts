import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { ConfigError } from "./errors";
import { normalizeIdeas } from "./normalize";
import { createNvidiaModel } from "./nvidia";
import { buildUserPrompt, SYSTEM_PROMPT } from "./prompt";
import { modelOutputSchema, type GenerateInput, type Ideas, type ModelOutput } from "./schema";

export { ConfigError } from "./errors";

export const DEFAULT_MODEL = "claude-sonnet-5-5";

/** The one thing we need from a model client; lets tests swap in a fake. */
export type IdeaModel = (input: GenerateInput) => Promise<ModelOutput | null>;

export function createClaudeModel(
  apiKey = process.env.ANTHROPIC_API_KEY,
  model = process.env.ANTHROPIC_MODEL || DEFAULT_MODEL,
): IdeaModel {
  if (!apiKey) {
    throw new ConfigError("ANTHROPIC_API_KEY is not set on the server.");
  }
  // Worst case (2 attempts x 25s) stays inside the route's 60s maxDuration.
  const client = new Anthropic({ apiKey, maxRetries: 1, timeout: 25_000 });

  return async (input) => {
    const message = await client.messages.parse({
      model,
      max_tokens: 2048,
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: buildUserPrompt(input) }],
      output_config: { format: zodOutputFormat(modelOutputSchema) },
    });
    return message.parsed_output ?? null;
  };
}

/**
 * NVIDIA (Nemotron) is the default provider; Claude is used when only an
 * Anthropic key is configured.
 */
export function createDefaultModel(
  env: Readonly<Record<string, string | undefined>> = process.env,
): IdeaModel {
  if (env.NVIDIA_API_KEY) {
    return createNvidiaModel(env.NVIDIA_API_KEY, env.NVIDIA_MODEL || undefined);
  }
  if (env.ANTHROPIC_API_KEY) {
    return createClaudeModel(env.ANTHROPIC_API_KEY, env.ANTHROPIC_MODEL || DEFAULT_MODEL);
  }
  throw new ConfigError("No AI provider configured. Set NVIDIA_API_KEY or ANTHROPIC_API_KEY.");
}

export async function generateIdeas(input: GenerateInput, model: IdeaModel): Promise<Ideas> {
  const output = await model(input);
  if (!output) {
    throw new Error("The model did not return usable JSON.");
  }
  return normalizeIdeas(output);
}
