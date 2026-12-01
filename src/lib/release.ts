import * as z from "zod/v4";
import { decodeJson, encodeJson } from "./codec";
import { KINDS } from "./schema";

/** Keep shared links comfortably under common URL limits (~8 KB). */
export const MAX_ENCODED_LENGTH = 6000;

const httpUrl = z
  .url({ protocol: /^https?$/, hostname: z.regexes.domain })
  .max(500, "Links must be under 500 characters.");

const httpsUrl = z
  .url({ protocol: /^https$/, hostname: z.regexes.domain })
  .max(500, "Cover URL must be under 500 characters.");

export const releaseSchema = z.object({
  v: z.literal(1),
  kind: z.enum(KINDS),
  title: z.string().trim().min(1, "Add a title.").max(100),
  creator: z.string().trim().min(1, "Add the artist or studio name.").max(80),
  tagline: z.string().trim().max(80).default(""),
  description: z.string().trim().max(5000).default(""),
  hashtags: z.array(z.string().max(40)).max(15).default([]),
  credits: z
    .array(z.object({ role: z.string().trim().min(1).max(40), name: z.string().trim().min(1).max(80) }))
    .max(20)
    .default([]),
  links: z
    .array(z.object({ label: z.string().trim().min(1).max(40), url: httpUrl }))
    .max(8)
    .default([]),
  media: httpUrl.optional(),
  cover: httpsUrl.optional(),
});
export type Release = z.infer<typeof releaseSchema>;
export type ReleaseInput = z.input<typeof releaseSchema>;

export interface Embed {
  provider: "YouTube" | "Vimeo" | "Spotify" | "SoundCloud";
  src: string;
  /** "video" = 16:9 frame; "audio" = short fixed-height player. */
  shape: "video" | "audio";
  height?: number;
}

function safeUrl(raw: string): URL | null {
  try {
    const url = new URL(raw.trim());
    return url.protocol === "https:" || url.protocol === "http:" ? url : null;
  } catch {
    return null;
  }
}

/**
 * Turn a pasted track/trailer link into an embed we build ourselves.
 * Only known hosts and strictly validated IDs are accepted, so a release
 * link can never point the iframe at an arbitrary site.
 */
export function parseEmbed(raw: string | undefined): Embed | null {
  if (!raw) return null;
  const url = safeUrl(raw);
  if (!url) return null;
  const host = url.hostname.replace(/^(www\.|m\.|music\.)/, "");
  const parts = url.pathname.split("/").filter(Boolean);

  if (host === "youtube.com" || host === "youtu.be") {
    const id =
      host === "youtu.be"
        ? parts[0]
        : parts[0] === "watch"
          ? url.searchParams.get("v")
          : ["shorts", "embed", "live"].includes(parts[0] ?? "")
            ? parts[1]
            : null;
    return id && /^[A-Za-z0-9_-]{11}$/.test(id)
      ? { provider: "YouTube", src: `https://www.youtube-nocookie.com/embed/${id}`, shape: "video" }
      : null;
  }

  if (host === "vimeo.com") {
    const id = parts.find((p) => /^\d{6,12}$/.test(p));
    return id ? { provider: "Vimeo", src: `https://player.vimeo.com/video/${id}`, shape: "video" } : null;
  }

  if (host === "open.spotify.com") {
    const rest = parts[0]?.startsWith("intl-") ? parts.slice(1) : parts;
    const [type, id] = rest;
    if (!type || !id || !["track", "album", "playlist", "episode"].includes(type)) return null;
    if (!/^[A-Za-z0-9]{22}$/.test(id)) return null;
    return {
      provider: "Spotify",
      src: `https://open.spotify.com/embed/${type}/${id}`,
      shape: "audio",
      height: type === "track" || type === "episode" ? 152 : 352,
    };
  }

  if (host === "soundcloud.com") {
    if (parts.length < 2 || !parts.every((p) => /^[A-Za-z0-9_-]+$/.test(p))) return null;
    const clean = `https://soundcloud.com/${parts.join("/")}`;
    return {
      provider: "SoundCloud",
      src: `https://w.soundcloud.com/player/?url=${encodeURIComponent(clean)}&color=%23d6402b&visual=true`,
      shape: "audio",
      height: 300,
    };
  }

  return null;
}

/** "Role: Name" per line. Lines without a colon are ignored. */
export function parseCredits(text: string): Release["credits"] {
  return text
    .split(/\r?\n/)
    .map((line) => line.match(/^\s*([^:]{1,40}):\s*(.+?)\s*$/))
    .filter((m): m is RegExpMatchArray => m !== null)
    .map((m) => ({ role: m[1]!.trim(), name: m[2]!.trim() }))
    .slice(0, 20);
}

export function formatCredits(credits: Release["credits"]): string {
  return credits.map((c) => `${c.role}: ${c.name}`).join("\n");
}

/** "Label | https://…" or a bare URL per line (label = host name). */
export function parseLinks(text: string): Array<{ label: string; url: string }> {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .flatMap((line) => {
      const [first, ...rest] = line.split("|");
      const label = rest.length ? first!.trim() : "";
      const url = safeUrl(rest.length ? rest.join("|") : first!);
      if (!url) return [];
      return [{ label: (label || url.hostname.replace(/^www\./, "")).slice(0, 40), url: url.href }];
    })
    .slice(0, 8);
}

/** Split the generated description into body text and its "Credits" block. */
export function splitDescription(description: string): { body: string; credits: Release["credits"] } {
  const lines = description.split(/\r?\n/);
  const start = lines.findIndex((l) => /^\s*credits\s*:?\s*$/i.test(l));
  if (start === -1) return { body: description.trim(), credits: [] };

  let end = start + 1;
  while (end < lines.length && /^\s*[^:]{1,40}:\s*\S/.test(lines[end]!)) end++;
  const credits = parseCredits(lines.slice(start + 1, end).join("\n"));
  const body = [...lines.slice(0, start), ...lines.slice(end)]
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { body, credits };
}

export async function encodeRelease(input: ReleaseInput): Promise<string> {
  const release = releaseSchema.parse(input);
  return encodeJson(release);
}

export async function decodeRelease(param: string | undefined | null): Promise<Release | null> {
  if (!param || param.length > MAX_ENCODED_LENGTH * 2) return null;
  const parsed = releaseSchema.safeParse(await decodeJson(param));
  return parsed.success ? parsed.data : null;
}
