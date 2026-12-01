import { LIMITS, type Ideas, type ModelOutput, type TitleIdea } from "./schema";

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
  const body = raw.trim().replace(/^#+/, "").replace(/[^\p{L}\p{M}\p{N}_]/gu, "");
  // YouTube ignores hashtags made only of digits (e.g. #2024).
  return body && !/^\d+$/.test(body) ? `#${body}` : "";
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

/** Enforce counts, lengths and formatting the model may not respect. */
export function normalizeIdeas(output: ModelOutput): Ideas {
  const titles = uniqueBy(output.titles.map(toTitleIdea), (t) => t.title.toLowerCase()).slice(
    0,
    LIMITS.titleCount,
  );

  const hashtags = uniqueBy(output.hashtags.map(toHashtag), (h) => h.toLowerCase()).slice(
    0,
    LIMITS.hashtagMax,
  );

  const thumbnailText = uniqueBy(
    output.thumbnailText.map((t) => t.trim()),
    (t) => t.toLowerCase(),
  ).slice(0, LIMITS.thumbnailCount);

  const description = output.description.trim().slice(0, LIMITS.descriptionMax);

  if (titles.length === 0 || !description) {
    throw new Error("The model returned empty results.");
  }

  return { titles, description, hashtags, thumbnailText };
}
