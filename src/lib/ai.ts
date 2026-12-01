import type * as z from "zod/v4";

/** One structured-output request: prompts in, schema-validated JSON out. */
export interface StructuredRequest<T> {
  /** Short identifier sent to providers that name their JSON schema. */
  name: string;
  system: string;
  user: string;
  schema: z.ZodType<T>;
  temperature?: number;
  maxTokens?: number;
}

/**
 * Provider-agnostic client. Resolves to null when the model's reply doesn't
 * match the schema; throws for transport/HTTP failures.
 */
export type StructuredClient = <T>(request: StructuredRequest<T>) => Promise<T | null>;
