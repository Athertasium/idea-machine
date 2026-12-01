import { describe, expect, it } from "vitest";
import {
  addEntry,
  HISTORY_MAX,
  parseHistory,
  removeEntry,
  timeAgo,
  updateEntry,
  type HistoryEntry,
} from "./history";
import type { Ideas } from "./schema";

const ideas = (title = "Rain Over Bandra"): Ideas => ({
  titles: [{ title, angle: "Place-led", length: title.length, tooLong: false }],
  description: "First rain on hot streets.",
  hashtags: ["#monsoon", "#lofi"],
  thumbnailText: ["FIRST RAIN"],
});

const entry = (id: number, title?: string): HistoryEntry => ({
  id,
  createdAt: id,
  request: { topic: "Monsoon in Mumbai", kind: "song", vibe: "", language: "en" },
  ideas: ideas(title),
});

describe("parseHistory", () => {
  it("returns [] for missing, malformed or non-array data", () => {
    expect(parseHistory(null)).toEqual([]);
    expect(parseHistory("")).toEqual([]);
    expect(parseHistory("{not json")).toEqual([]);
    expect(parseHistory(JSON.stringify({ id: 1 }))).toEqual([]);
  });

  it("round-trips valid entries", () => {
    const list = [entry(2), entry(1)];
    expect(parseHistory(JSON.stringify(list))).toEqual(list);
  });

  it("drops only the entries that fail validation", () => {
    const bad = { ...entry(3), request: { topic: "x", kind: "podcast" } };
    const noTitles = { ...entry(4), ideas: { ...ideas(), titles: [] } };
    const parsed = parseHistory(JSON.stringify([entry(5), bad, noTitles, "junk", entry(1)]));
    expect(parsed.map((e) => e.id)).toEqual([5, 1]);
  });

  it("fills defaults for older entries without vibe or language", () => {
    const old = { ...entry(1), request: { topic: "Monsoon in Mumbai", kind: "song" } };
    expect(parseHistory(JSON.stringify([old]))[0]?.request).toEqual({
      topic: "Monsoon in Mumbai",
      kind: "song",
      vibe: "",
      language: "en",
    });
  });

  it("caps the list length", () => {
    const many = Array.from({ length: HISTORY_MAX + 5 }, (_, i) => entry(i + 1));
    expect(parseHistory(JSON.stringify(many))).toHaveLength(HISTORY_MAX);
  });
});

describe("history updates", () => {
  it("adds newest first, replaces same id and caps length without mutating", () => {
    const start = [entry(2), entry(1)];
    const added = addEntry(start, entry(3));
    expect(added.map((e) => e.id)).toEqual([3, 2, 1]);
    expect(start.map((e) => e.id)).toEqual([2, 1]);

    expect(addEntry(added, entry(1, "Again")).map((e) => e.id)).toEqual([1, 3, 2]);

    const full = Array.from({ length: HISTORY_MAX }, (_, i) => entry(i + 1));
    const next = addEntry(full, entry(99));
    expect(next).toHaveLength(HISTORY_MAX);
    expect(next[0]?.id).toBe(99);
  });

  it("updates ideas in place and leaves other entries alone", () => {
    const start = [entry(2), entry(1)];
    const next = updateEntry(start, 1, ideas("Bandra, First Rain"));
    expect(next[1]?.ideas.titles[0]?.title).toBe("Bandra, First Rain");
    expect(next[0]).toBe(start[0]);
    expect(start[1]?.ideas.titles[0]?.title).toBe("Rain Over Bandra");
    expect(updateEntry(start, 42, ideas())).toEqual(start);
  });

  it("removes by id", () => {
    expect(removeEntry([entry(2), entry(1)], 2).map((e) => e.id)).toEqual([1]);
  });
});

describe("timeAgo", () => {
  const now = 1_000_000_000;
  it.each([
    [now, "just now"],
    [now + 5_000, "just now"],
    [now - 30_000, "just now"],
    [now - 5 * 60_000, "5 min ago"],
    [now - 3 * 3_600_000, "3 h ago"],
    [now - 50 * 3_600_000, "2 d ago"],
  ])("formats %i", (then, label) => {
    expect(timeAgo(then, now)).toBe(label);
  });
});
