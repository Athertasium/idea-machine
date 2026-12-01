"use client";

import { useState } from "react";
import { LIMITS, type ApiResponse, type GenerateInput, type Riffs, type TitleIdea } from "@/lib/schema";
import { CopyButton } from "./copy-button";

type RiffState =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "done"; riffs: Riffs };

async function requestRiffs(request: GenerateInput, title: string): Promise<Riffs> {
  const res = await fetch("/api/riff", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...request, title }),
  });
  let body: ApiResponse<Riffs>;
  try {
    body = (await res.json()) as ApiResponse<Riffs>;
  } catch {
    throw new Error(`The server returned an unexpected response (${res.status}).`);
  }
  if (!body.success) throw new Error(body.error);
  return body.data;
}

export function useRiff(request: GenerateInput, title: string) {
  const [state, setState] = useState<RiffState>({ kind: "idle" });

  async function riff() {
    if (state.kind === "loading") return;
    setState({ kind: "loading" });
    try {
      setState({ kind: "done", riffs: await requestRiffs(request, title) });
    } catch (error: unknown) {
      setState({ kind: "error", message: error instanceof Error ? error.message : "Something went wrong." });
    }
  }

  return { state, riff, close: () => setState({ kind: "idle" }) };
}

export function RiffButton({ loading, onClick }: { loading: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={loading}
      className="shrink-0 rounded-full border border-signal/60 px-3 py-1 font-mono text-[11px] uppercase tracking-wider text-signal transition-colors duration-[var(--duration-fast)] hover:bg-signal hover:text-signal-ink disabled:opacity-60"
    >
      {loading ? "Riffing…" : "Riff"}
    </button>
  );
}

export function RiffList({ state, current, onUse, onRetry, onClose }: {
  state: RiffState;
  /** The title currently in this slot, so the matching riff shows as in use. */
  current: string;
  onUse: (idea: TitleIdea) => void;
  onRetry: () => void;
  onClose: () => void;
}) {
  if (state.kind === "idle") return null;

  return (
    <div className="col-span-full mt-3 ml-[2.75rem] border-l-2 border-signal pl-4" aria-live="polite">
      {state.kind === "loading" && (
        <ul aria-busy="true" aria-label="Writing variations" className="flex flex-col gap-2 py-1">
          {Array.from({ length: LIMITS.riffCount }, (_, i) => (
            <li key={i} className="skeleton h-4" style={{ width: `${45 + ((i * 13) % 35)}%` }} />
          ))}
        </ul>
      )}

      {state.kind === "error" && (
        <p role="alert" className="flex flex-wrap items-center gap-3 text-sm text-signal">
          {state.message}
          <button type="button" onClick={onRetry} className="underline underline-offset-4">
            Try again
          </button>
        </p>
      )}

      {state.kind === "done" && (
        <>
          <ul className="flex flex-col">
            {state.riffs.titles.map((t) => (
              <li key={t.title} className="rise flex items-start justify-between gap-3 py-1.5">
                <div className="min-w-0">
                  <p className="font-display text-base leading-snug">{t.title}</p>
                  <p className="text-[11px] uppercase tracking-[0.12em] text-ink-soft">
                    {t.angle}
                    <span className={`ml-2 font-mono normal-case tracking-normal ${t.tooLong ? "text-signal" : ""}`}>
                      {t.length}
                    </span>
                  </p>
                </div>
                <div className="flex shrink-0 gap-1.5">
                  {t.title === current ? (
                    <span className="rounded-full bg-ink px-3 py-1 font-mono text-[11px] uppercase tracking-wider text-paper">
                      In use
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onUse(t)}
                      className="rounded-full border border-ink px-3 py-1 font-mono text-[11px] uppercase tracking-wider transition-colors duration-[var(--duration-fast)] hover:bg-ink hover:text-paper"
                    >
                      Use
                    </button>
                  )}
                  <CopyButton text={t.title} />
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-1 flex gap-4 font-mono text-[11px] uppercase tracking-wider text-ink-soft">
            <button type="button" onClick={onRetry} className="hover:text-ink">
              More like this
            </button>
            <button type="button" onClick={onClose} className="hover:text-ink">
              Hide
            </button>
          </div>
        </>
      )}
    </div>
  );
}
