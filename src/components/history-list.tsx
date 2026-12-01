"use client";

import { useSyncExternalStore } from "react";
import { timeAgo, type HistoryEntry } from "@/lib/history";
import type { Kind } from "@/lib/schema";

const KIND_LABEL: Record<Kind, string> = { song: "Song", film: "Film" };

const MINUTE = 60_000;

function subscribeMinute(onTick: () => void): () => void {
  const timer = setInterval(onTick, MINUTE);
  return () => clearInterval(timer);
}

/**
 * Current time rounded to the minute, so "5 min ago" labels stay honest.
 * Read through an external store so the clock is never read while prerendering
 * (the server snapshot is 0, and history is always empty there).
 */
function useNow(): number {
  return useSyncExternalStore(
    subscribeMinute,
    () => Math.floor(Date.now() / MINUTE) * MINUTE,
    () => 0,
  );
}

interface HistoryListProps {
  entries: readonly HistoryEntry[];
  activeId: number | null;
  onOpen: (entry: HistoryEntry) => void;
  onRemove: (id: number) => void;
  onClear: () => void;
}

export function HistoryList({ entries, activeId, onOpen, onRemove, onClear }: HistoryListProps) {
  const now = useNow();
  if (entries.length === 0) return null;

  return (
    <div className="flex flex-col gap-2 border-t border-rule pt-5">
      <div className="flex items-baseline justify-between">
        <span className="font-mono text-xs uppercase tracking-[0.18em] text-ink-soft">Recent</span>
        <button
          type="button"
          onClick={onClear}
          className="font-mono text-[11px] uppercase tracking-wider text-ink-soft underline-offset-4 hover:text-ink hover:underline"
        >
          Clear
        </button>
      </div>
      <ul className="flex flex-col">
        {entries.map((entry) => {
          const active = entry.id === activeId;
          return (
            <li key={entry.id} className="group flex items-start gap-2">
              <button
                type="button"
                onClick={() => onOpen(entry)}
                aria-current={active ? "true" : undefined}
                className={`min-w-0 flex-1 py-1.5 text-left text-sm transition-colors ${
                  active ? "text-ink" : "text-ink-soft hover:text-ink"
                }`}
              >
                <span className="flex items-baseline gap-2">
                  <span className={`font-mono text-[11px] uppercase ${active ? "text-signal" : "text-ink-soft"}`}>
                    {KIND_LABEL[entry.request.kind]}
                  </span>
                  <span className="truncate">{entry.ideas.titles[0]?.title ?? entry.request.topic}</span>
                </span>
                <span className="block truncate font-mono text-[11px] text-ink-soft">
                  {timeAgo(entry.createdAt, now)} · {entry.request.topic}
                </span>
              </button>
              <button
                type="button"
                onClick={() => onRemove(entry.id)}
                aria-label={`Remove “${entry.request.topic}” from recent`}
                className="mt-1.5 rounded-full px-1.5 font-mono text-xs text-ink-soft opacity-60 transition-opacity hover:text-signal group-hover:opacity-100 focus-visible:opacity-100"
              >
                ×
              </button>
            </li>
          );
        })}
      </ul>
      <p className="text-[11px] text-ink-soft">Saved in this browser only.</p>
    </div>
  );
}
