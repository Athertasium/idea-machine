import { describe, expect, it } from "vitest";
import { decodeJson, encodeJson, fromBase64Url, toBase64Url } from "./codec";
import {
  decodeRelease,
  encodeRelease,
  formatCredits,
  parseCredits,
  parseEmbed,
  parseLinks,
  releaseSchema,
  splitDescription,
  type ReleaseInput,
} from "./release";

const base: ReleaseInput = {
  v: 1,
  kind: "song",
  title: "3AM, Still Driving",
  creator: "Moon Static",
  tagline: "NO WAY BACK",
  description: "Some roads only make sense at 3am. मुंबई 🎬",
  hashtags: ["#synthwave"],
  credits: [{ role: "Music", name: "Moon Static" }],
  links: [{ label: "Spotify", url: "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC" }],
  media: "https://youtu.be/dQw4w9WgXcQ",
  cover: "https://images.example.com/cover.jpg",
};

describe("codec", () => {
  it("round-trips bytes through base64url", () => {
    const bytes = Uint8Array.from([0, 1, 250, 251, 252, 253, 254, 255]);
    const text = toBase64Url(bytes);
    expect(text).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(fromBase64Url(text)).toEqual(bytes);
  });

  it("rejects non-base64url input", () => {
    expect(fromBase64Url("not+valid/")).toBeNull();
    expect(fromBase64Url("a")).toBeNull();
  });

  it("round-trips JSON and returns null for garbage", async () => {
    const value = { a: [1, 2, 3], text: "héllo ✨" };
    expect(await decodeJson(await encodeJson(value))).toEqual(value);
    expect(await decodeJson("AAAA")).toBeNull();
    expect(await decodeJson("")).toBeNull();
  });

  it("refuses payloads that inflate past the byte cap", async () => {
    const big = await encodeJson({ s: "x".repeat(10_000) });
    expect(await decodeJson(big, 1000)).toBeNull();
  });
});

describe("release encoding", () => {
  it("round-trips a full release", async () => {
    const encoded = await encodeRelease(base);
    expect(encoded.length).toBeLessThan(1000);
    expect(await decodeRelease(encoded)).toEqual(releaseSchema.parse(base));
  });

  it("fills defaults for optional fields", async () => {
    const decoded = await decodeRelease(
      await encodeRelease({ v: 1, kind: "film", title: "Keeper", creator: "Studio" }),
    );
    expect(decoded).toMatchObject({ tagline: "", description: "", hashtags: [], credits: [], links: [] });
  });

  it("rejects tampered or invalid data", async () => {
    expect(await decodeRelease(null)).toBeNull();
    expect(await decodeRelease("garbage!!")).toBeNull();
    const badLink = await encodeJson({ ...base, links: [{ label: "x", url: "javascript:alert(1)" }] });
    expect(await decodeRelease(badLink)).toBeNull();
    const httpCover = await encodeJson({ ...base, cover: "http://insecure.example.com/a.png" });
    expect(await decodeRelease(httpCover)).toBeNull();
    expect(await decodeRelease("a".repeat(20_000))).toBeNull();
  });

  it("encodeRelease validates input", async () => {
    await expect(encodeRelease({ ...base, creator: "  " })).rejects.toThrow();
  });
});

describe("parseEmbed", () => {
  it.each([
    ["https://www.youtube.com/watch?v=dQw4w9WgXcQ", "YouTube", "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"],
    ["https://youtu.be/dQw4w9WgXcQ?t=10", "YouTube", "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"],
    ["https://youtube.com/shorts/dQw4w9WgXcQ", "YouTube", "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"],
    ["https://music.youtube.com/watch?v=dQw4w9WgXcQ", "YouTube", "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"],
    ["https://vimeo.com/76979871", "Vimeo", "https://player.vimeo.com/video/76979871"],
    [
      "https://open.spotify.com/intl-de/track/4uLU6hMCjMI75M1A2tKUQC?si=abc",
      "Spotify",
      "https://open.spotify.com/embed/track/4uLU6hMCjMI75M1A2tKUQC",
    ],
  ])("%s", (url, provider, src) => {
    expect(parseEmbed(url)).toMatchObject({ provider, src });
  });

  it("builds SoundCloud widget URLs from a cleaned path", () => {
    const embed = parseEmbed("https://soundcloud.com/artist/track-name?si=1");
    expect(embed?.provider).toBe("SoundCloud");
    expect(embed?.src).toContain(encodeURIComponent("https://soundcloud.com/artist/track-name"));
    expect(embed?.src).not.toContain("si=1");
  });

  it("uses taller players for Spotify albums", () => {
    expect(parseEmbed("https://open.spotify.com/album/4uLU6hMCjMI75M1A2tKUQC")?.height).toBe(352);
  });

  it.each([
    undefined,
    "",
    "not a url",
    "javascript:alert(1)",
    "https://evil.com/watch?v=dQw4w9WgXcQ",
    "https://youtube.com/watch?v=short",
    "https://youtube.com/channel/abc",
    "https://vimeo.com/about",
    "https://open.spotify.com/artist/4uLU6hMCjMI75M1A2tKUQC",
    "https://open.spotify.com/track/tooShort",
    "https://soundcloud.com/only-artist",
    "https://soundcloud.com/a/b%3Cscript",
  ])("rejects %s", (url) => {
    expect(parseEmbed(url)).toBeNull();
  });
});

describe("credits and links", () => {
  it("parses and formats credits", () => {
    const credits = parseCredits("Music: Moon Static\nno colon here\n  Visuals :  Studio X  ");
    expect(credits).toEqual([
      { role: "Music", name: "Moon Static" },
      { role: "Visuals", name: "Studio X" },
    ]);
    expect(formatCredits(credits)).toBe("Music: Moon Static\nVisuals: Studio X");
  });

  it("parses labelled and bare links, dropping unsafe ones", () => {
    expect(
      parseLinks("Spotify | https://open.spotify.com/x\nhttps://www.instagram.com/moon\njavascript:alert(1)\nnope"),
    ).toEqual([
      { label: "Spotify", url: "https://open.spotify.com/x" },
      { label: "instagram.com", url: "https://www.instagram.com/moon" },
    ]);
  });
});

describe("splitDescription", () => {
  it("pulls the credits block out of the body", () => {
    const { body, credits } = splitDescription(
      "Line one.\nLine two.\n\nCredits:\nMusic: [artist]\nVisuals: [studio]\n\nSubscribe for more.",
    );
    expect(credits).toEqual([
      { role: "Music", name: "[artist]" },
      { role: "Visuals", name: "[studio]" },
    ]);
    expect(body).toBe("Line one.\nLine two.\n\nSubscribe for more.");
  });

  it("leaves descriptions without credits alone", () => {
    expect(splitDescription("  Just text.  ")).toEqual({ body: "Just text.", credits: [] });
  });
});
