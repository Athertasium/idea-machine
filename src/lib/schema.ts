import * as z from "zod/v4";

export const KINDS = ["song", "film"] as const;
export type Kind = (typeof KINDS)[number];

export const LANGUAGES = ["en", "hi", "hinglish"] as const;
export type Language = (typeof LANGUAGES)[number];

export const LIMITS = {
  topicMin: 3,
  topicMax: 300,
  vibeMax: 80,
  titleCount: 6,
  hashtagMin: 8,
  hashtagMax: 15,
  thumbnailCount: 3,
  riffCount: 5,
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
  language: z.enum(LANGUAGES).optional().default("en"),
});
export type GenerateInput = z.infer<typeof generateInputSchema>;

/** POST /api/riff: the original request plus the title to riff on. */
export const riffInputSchema = generateInputSchema.extend({
  title: z.string().trim().min(1, "Pick a title to riff on.").max(LIMITS.titleHardMax),
});
export type RiffInput = z.infer<typeof riffInputSchema>;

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
  /** Asked for in parts so the layout (hook, body, credits, CTA) can't be skipped; joined in normalize. */
  description: z.object({
    hook: z.string(),
    body: z.string(),
    credits: z.array(z.object({ role: z.string(), name: z.string() })),
    subscribe: z.string(),
  }),
  hashtags: z.array(z.string()),
  thumbnailText: z.array(z.string()),
});
export type ModelOutput = z.infer<typeof modelOutputSchema>;

export const riffOutputSchema = z.object({
  titles: z.array(z.object({ title: z.string(), angle: z.string() })),
});
export type RiffOutput = z.infer<typeof riffOutputSchema>;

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

export interface Riffs {
  titles: TitleIdea[];
}

export type ApiResponse<T> =
  | { success: true; data: T; error: null }
  | { success: false; data: null; error: string };
