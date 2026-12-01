/**
 * Compress JSON into a URL-safe string and back, using the standard
 * CompressionStream API (available in modern browsers and Node 18+).
 */

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const blob = new Blob([bytes as BlobPart]);
  const out = blob.stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

export function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function fromBase64Url(text: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]*$/.test(text)) return null;
  const padded = text.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((text.length + 3) % 4);
  try {
    const binary = atob(padded);
    return Uint8Array.from(binary, (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

export async function encodeJson(value: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  return toBase64Url(await pipe(bytes, new CompressionStream("deflate-raw")));
}

/** Returns null for anything that isn't valid compressed JSON; never throws. */
export async function decodeJson(text: string, maxBytes = 64 * 1024): Promise<unknown> {
  const bytes = fromBase64Url(text);
  if (!bytes || bytes.length === 0) return null;
  try {
    const raw = await pipe(bytes, new DecompressionStream("deflate-raw"));
    if (raw.length > maxBytes) return null;
    return JSON.parse(new TextDecoder().decode(raw));
  } catch {
    return null;
  }
}
