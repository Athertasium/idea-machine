import { describe, expect, it } from "vitest";
import {
  coverGradient,
  hashString,
  MAX_COVER_BYTES,
  placeholderDuration,
  validateCover,
} from "./preview";

describe("hashString", () => {
  it("is stable and spreads different inputs", () => {
    expect(hashString("Rearview")).toBe(hashString("Rearview"));
    expect(hashString("Rearview")).not.toBe(hashString("Rearview!"));
    expect(hashString("")).toBe(0x811c9dc5);
  });
});

describe("coverGradient", () => {
  it("is deterministic per title and valid CSS-ish", () => {
    const g = coverGradient("3AM, Still Driving");
    expect(g).toBe(coverGradient("3AM, Still Driving"));
    expect(g).toMatch(/^linear-gradient\(\d+deg, oklch\(.+\) 0%, oklch\(.+\) 100%\)$/);
    expect(coverGradient("other")).not.toBe(g);
  });
});

describe("placeholderDuration", () => {
  it("gives song-length and film-length runtimes", () => {
    for (const seed of ["a", "b", "c", "long title here"]) {
      const [sm, ss] = placeholderDuration("song", seed).split(":").map(Number);
      const songSecs = sm! * 60 + ss!;
      expect(songSecs).toBeGreaterThanOrEqual(150);
      expect(songSecs).toBeLessThan(270);

      const [fm, fs] = placeholderDuration("film", seed).split(":").map(Number);
      const filmSecs = fm! * 60 + fs!;
      expect(filmSecs).toBeGreaterThanOrEqual(420);
      expect(filmSecs).toBeLessThan(1320);
    }
    expect(placeholderDuration("song", "x")).toMatch(/^\d+:\d{2}$/);
  });
});

describe("validateCover", () => {
  it("accepts images under the limit and rejects others", () => {
    expect(validateCover({ type: "image/png", size: 1000 })).toEqual({ ok: true });
    expect(validateCover({ type: "image/svg+xml", size: 10 }).ok).toBe(false);
    expect(validateCover({ type: "application/pdf", size: 10 }).ok).toBe(false);
    expect(validateCover({ type: "image/jpeg", size: MAX_COVER_BYTES + 1 })).toEqual({
      ok: false,
      error: "Keep the cover under 10 MB.",
    });
  });
});
