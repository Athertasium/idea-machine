"use client";

import { useSyncExternalStore } from "react";
import { HISTORY_KEY, parseHistory, type HistoryEntry } from "@/lib/history";

const EMPTY: readonly HistoryEntry[] = [];
const listeners = new Set<() => void>();

// Cache by raw string so getSnapshot returns a stable reference between renders.
let cachedRaw: string | null = null;
let cached: readonly HistoryEntry[] = EMPTY;

function read(): string | null {
  try {
    return window.localStorage.getItem(HISTORY_KEY);
  } catch {
    // Storage can be blocked (privacy mode, disabled cookies).
    return null;
  }
}

function getSnapshot(): readonly HistoryEntry[] {
  const raw = read();
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cached = parseHistory(raw);
  }
  return cached;
}

function getServerSnapshot(): readonly HistoryEntry[] {
  return EMPTY;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  // Keep other tabs in sync.
  const onStorage = (event: StorageEvent) => {
    if (event.key === HISTORY_KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/**
 * Apply a pure update to the stored history. Returns false if the browser
 * refused to save (quota or blocked storage) so callers can stay quiet about it.
 */
export function writeHistory(update: (current: readonly HistoryEntry[]) => HistoryEntry[]): boolean {
  const next = update(getSnapshot());
  try {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  } catch {
    return false;
  }
  listeners.forEach((listener) => listener());
  return true;
}

export function clearHistory(): void {
  try {
    window.localStorage.removeItem(HISTORY_KEY);
  } catch {
    return;
  }
  listeners.forEach((listener) => listener());
}

export function useHistory(): readonly HistoryEntry[] {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
