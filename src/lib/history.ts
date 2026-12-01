import * as z from "zod/v4";
import { generateInputSchema, LIMITS, type GenerateInput, type Ideas } from "./schema";

/** Bump the suffix if the stored shape ever changes incompatibly. */
export const HISTORY_KEY = "idea-machine:history:v1";
export const HISTORY_MAX = 10;

export interface HistoryEntry {
  id: number;
  createdAt: number;
  request: GenerateInput;
  ideas: Ideas;
}

/**
 * localStorage is user-editable, so everything read back is validated. An
 * entry that fails is dropped on its own instead of wiping the whole list.
 */
const titleIdeaSchema = z.object({
  title: z.string().min(1).max(LIMITS.titleHardMax),
  angle: z.string().max(200),
  length: z.number().int().nonnegative(),
  tooLong: z.boolean(),
});

const ideasSchema = z.object({
  titles: z.array(titleIdeaSchema).min(1).max(LIMITS.titleCount),
  description: z.string().min(1).max(LIMITS.descriptionMax),
  hashtags: z.array(z.string().max(64)).max(LIMITS.hashtagMax),
  thumbnailText: z.array(z.string().max(200)).max(LIMITS.thumbnailCount),
});

const entrySchema = z.object({
  id: z.number().int(),
  createdAt: z.number().int(),
  request: generateInputSchema,
  ideas: ideasSchema,
});

/** Parse a raw localStorage value. Never throws; bad data yields []. */
export function parseHistory(raw: string | null): HistoryEntry[] {
  if (!raw) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  return data
    .flatMap((item) => {
      const parsed = entrySchema.safeParse(item);
      return parsed.success ? [parsed.data] : [];
    })
    .slice(0, HISTORY_MAX);
}

/** Newest first; replaces an entry with the same id; keeps at most HISTORY_MAX. */
export function addEntry(history: readonly HistoryEntry[], entry: HistoryEntry): HistoryEntry[] {
  return [entry, ...history.filter((e) => e.id !== entry.id)].slice(0, HISTORY_MAX);
}

/** Swap in edited ideas (riffed titles, re-rolled sections) without reordering. */
export function updateEntry(history: readonly HistoryEntry[], id: number, ideas: Ideas): HistoryEntry[] {
  return history.map((e) => (e.id === id ? { ...e, ideas } : e));
}

export function removeEntry(history: readonly HistoryEntry[], id: number): HistoryEntry[] {
  return history.filter((e) => e.id !== id);
}

/** "just now", "5 min ago", "3 h ago", "2 d ago" — compact enough for a sidebar. */
export function timeAgo(then: number, now: number): string {
  const minutes = Math.floor(Math.max(0, now - then) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return `${Math.floor(hours / 24)} d ago`;
}
