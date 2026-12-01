import type { Ideas } from "./schema";

/** One copy-ready block with everything, for pasting into notes or a ticket. */
export function formatIdeasAsText(ideas: Ideas): string {
  const titles = ideas.titles.map((t, i) => `${i + 1}. ${t.title}`).join("\n");
  const thumbs = ideas.thumbnailText.map((t) => `- ${t}`).join("\n");
  return [
    "TITLES",
    titles,
    "",
    "DESCRIPTION",
    ideas.description,
    "",
    "HASHTAGS",
    ideas.hashtags.join(" "),
    ...(thumbs ? ["", "THUMBNAIL TEXT", thumbs] : []),
  ].join("\n");
}
