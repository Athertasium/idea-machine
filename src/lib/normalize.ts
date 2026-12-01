import { LIMITS, type Ideas, type ModelOutput, type RiffOutput, type Riffs, type TitleIdea } from "./schema";

/** Real search tags are short; long run-on compounds are almost always invented. */
const HASHTAG_MAX_CHARS = 24;
/** #ai, #aiart, #aigeneratedmusic… but not real words like #air or #aisle. */
const AI_TAG =
  /^#(?:ai|artificialintelligence|ai(?:art|music|video|film|generated|animation|artist|cinema|movie|song|visual|created|made)\w*)$/;

function uniqueBy<T>(items: readonly T[], key: (item: T) => string): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const k = key(item);
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export function toHashtag(raw: string): string {
  const body = raw
    .trim()
    .replace(/^#+/, "")
    .replace(/[^\p{L}\p{M}\p{N}_]/gu, "")
    .toLocaleLowerCase("en");
  // YouTube ignores hashtags made only of digits (e.g. #2024).
  if (!body || /^\d+$/.test(body) || [...body].length > HASHTAG_MAX_CHARS) return "";
  return `#${body}`;
}

/** Normalise, dedupe, keep at most one AI tag, and cap the count. */
export function cleanHashtags(raw: readonly string[]): string[] {
  let aiTags = 0;
  return uniqueBy(raw.map(toHashtag), (h) => h)
    .filter((tag) => !AI_TAG.test(tag) || aiTags++ === 0)
    .slice(0, LIMITS.hashtagMax);
}

function toTitleIdea(raw: { title: string; angle: string }): TitleIdea {
  // Slice by code points so an emoji at the cut-off isn't split in half.
  const chars = [...raw.title.trim().replace(/\s+/g, " ")].slice(0, LIMITS.titleHardMax);
  const title = chars.join("");
  const length = chars.length;
  return {
    title,
    angle: raw.angle.trim(),
    length,
    tooLong: length > LIMITS.titleSoftMax,
  };
}

const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();

/**
 * Join the description parts into YouTube's usual layout. The "Credits:" block
 * is what the release builder's splitDescription() looks for.
 */
export function composeDescription(parts: ModelOutput["description"]): string {
  const credits = parts.credits
    .map((c) => ({ role: oneLine(c.role).replace(/:$/, ""), name: oneLine(c.name) }))
    .filter((c) => c.role && c.name)
    .slice(0, 6)
    .map((c) => `${c.role}: ${c.name}`);
  return [
    oneLine(parts.hook),
    parts.body.trim(),
    credits.length ? `Credits:\n${credits.join("\n")}` : "",
    oneLine(parts.subscribe),
  ]
    .filter(Boolean)
    .join("\n\n");
}

/** Enforce counts, lengths and formatting the model may not respect. */
export function normalizeIdeas(output: ModelOutput): Ideas {
  const titles = uniqueBy(output.titles.map(toTitleIdea), (t) => t.title.toLowerCase()).slice(
    0,
    LIMITS.titleCount,
  );

  const hashtags = cleanHashtags(output.hashtags);

  const thumbnailText = uniqueBy(
    output.thumbnailText.map((t) => t.trim()),
    (t) => t.toLowerCase(),
  ).slice(0, LIMITS.thumbnailCount);

  const description = composeDescription(output.description).slice(0, LIMITS.descriptionMax);

  if (titles.length === 0 || !description) {
    throw new Error("The model returned empty results.");
  }

  return { titles, description, hashtags, thumbnailText };
}

/** Dedupe riffs, drop any that just repeat the original, and cap the count. */
export function normalizeRiffs(output: RiffOutput, original: string): Riffs {
  const originalKey = original.trim().toLowerCase();
  const titles = uniqueBy(output.titles.map(toTitleIdea), (t) => t.title.toLowerCase())
    .filter((t) => t.title.toLowerCase() !== originalKey)
    .slice(0, LIMITS.riffCount);
  if (titles.length === 0) {
    throw new Error("The model returned no usable variations.");
  }
  return { titles };
}
