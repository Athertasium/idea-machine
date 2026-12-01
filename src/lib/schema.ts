import * as z from "zod/v4";

export const KINDS = ["song", "film"] as const;
export type Kind = (typeof KINDS)[number];

export const LIMITS = {
  topicMin: 3,
  topicMax: 300,
  vibeMax: 80,
  titleCount: 6,
  hashtagMin: 8,
  hashtagMax: 15,
  thumbnailCount: 3,
  /** YouTube truncates titles in most surfaces at roughly this length. */
  titleSoftMax: 60,
  titleHardMax: 100,
  descriptionMax: 5000,
} as const;

/** What the browser sends to POST /api/generate. */
export const generateInputSchema = z.object({
  topic: z
    .string()
    .trim()
    .min(LIMITS.topicMin, `Topic needs at least ${LIMITS.topicMin} characters.`)
    .max(LIMITS.topicMax, `Keep the topic under ${LIMITS.topicMax} characters.`),
  kind: z.enum(KINDS),
  vibe: z
    .string()
    .trim()
    .max(LIMITS.vibeMax, `Keep the vibe under ${LIMITS.vibeMax} characters.`)
    .optional()
    .default(""),
});
export type GenerateInput = z.infer<typeof generateInputSchema>;

/**
 * Shape we ask the model for. Kept deliberately loose (no counts or lengths)
 * because structured-output JSON schemas ignore most constraints; we enforce
 * those in `normalizeIdeas` instead.
 */
export const modelOutputSchema = z.object({
  titles: z.array(
    z.object({
      title: z.string(),
      angle: z.string(),
    }),
  ),
  description: z.string(),
  hashtags: z.array(z.string()),
  thumbnailText: z.array(z.string()),
});
export type ModelOutput = z.infer<typeof modelOutputSchema>;

export interface TitleIdea {
  title: string;
  angle: string;
  length: number;
  tooLong: boolean;
}

export interface Ideas {
  titles: TitleIdea[];
  description: string;
  hashtags: string[];
  thumbnailText: string[];
}

export type ApiResponse<T> =
  | { success: true; data: T; error: null }
  | { success: false; data: null; error: string };
