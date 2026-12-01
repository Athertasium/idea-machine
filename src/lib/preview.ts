import type { Kind } from "./schema";

export const MAX_COVER_BYTES = 10 * 1024 * 1024;
const COVER_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif", "image/avif"] as const;

/** Small, stable 32-bit FNV-1a hash so the same title always gets the same colours. */
export function hashString(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** A moody two-tone gradient derived from the title, used when no cover is uploaded. */
export function coverGradient(seed: string): string {
  const hash = hashString(seed);
  const hueA = hash % 360;
  const hueB = (hueA + 40 + ((hash >>> 9) % 80)) % 360;
  const angle = 110 + ((hash >>> 17) % 70);
  return `linear-gradient(${angle}deg, oklch(32% 0.09 ${hueA}) 0%, oklch(55% 0.16 ${hueB}) 100%)`;
}

/** Plausible placeholder runtime for the card badge. */
export function placeholderDuration(kind: Kind, seed: string): string {
  const hash = hashString(seed);
  const seconds = kind === "song" ? 150 + (hash % 120) : 420 + (hash % 900);
  const m = Math.floor(seconds / 60);
  const s = String(seconds % 60).padStart(2, "0");
  return `${m}:${s}`;
}

export type CoverCheck = { ok: true } | { ok: false; error: string };

export function validateCover(file: { type: string; size: number }): CoverCheck {
  if (!(COVER_TYPES as readonly string[]).includes(file.type)) {
    return { ok: false, error: "Use a PNG, JPG, WebP, GIF or AVIF image." };
  }
  if (file.size > MAX_COVER_BYTES) {
    return { ok: false, error: "Keep the cover under 10 MB." };
  }
  return { ok: true };
}
