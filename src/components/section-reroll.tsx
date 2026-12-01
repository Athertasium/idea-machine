"use client";

import { useState } from "react";
import { currentExcerpt, type Section, type SectionPatch } from "@/lib/section";
import type { ApiResponse, GenerateInput, Ideas } from "@/lib/schema";

type RerollState = { kind: "idle" } | { kind: "loading" } | { kind: "error"; message: string };

async function requestSection(body: object): Promise<SectionPatch> {
  const res = await fetch("/api/section", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  let parsed: ApiResponse<SectionPatch>;
  try {
    parsed = (await res.json()) as ApiResponse<SectionPatch>;
  } catch {
    throw new Error(`The server returned an unexpected response (${res.status}).`);
  }
  if (!parsed.success) throw new Error(parsed.error);
  return parsed.data;
}

function pick(ideas: Ideas, section: Section): SectionPatch {
  switch (section) {
    case "description":
      return { description: ideas.description };
    case "hashtags":
      return { hashtags: ideas.hashtags };
    case "thumbnailText":
      return { thumbnailText: ideas.thumbnailText };
  }
}

interface UseRerollArgs {
  section: Section;
  request: GenerateInput;
  ideas: Ideas;
  title: string;
  onApply: (patch: SectionPatch) => void;
}

/** Re-roll one section of the results, keeping the version before it for Undo. */
export function useSectionReroll({ section, request, ideas, title, onApply }: UseRerollArgs) {
  const [state, setState] = useState<RerollState>({ kind: "idle" });
  const [previous, setPrevious] = useState<SectionPatch | null>(null);

  async function reroll() {
    if (state.kind === "loading") return;
    setState({ kind: "loading" });
    try {
      const patch = await requestSection({
        ...request,
        section,
        title,
        current: currentExcerpt(ideas, section),
      });
      setPrevious(pick(ideas, section));
      onApply(patch);
      setState({ kind: "idle" });
    } catch (error: unknown) {
      setState({ kind: "error", message: error instanceof Error ? error.message : "Something went wrong." });
    }
  }

  function undo() {
    if (!previous) return;
    onApply(previous);
    setPrevious(null);
  }

  return { state, reroll, undo, canUndo: previous !== null };
}

type RerollControls = ReturnType<typeof useSectionReroll>;

export function RerollButton({ controls, label }: { controls: RerollControls; label: string }) {
  const loading = controls.state.kind === "loading";
  return (
    <span className="flex items-center gap-1.5">
      {controls.canUndo && !loading && (
        <button
          type="button"
          onClick={controls.undo}
          className="px-1 font-mono text-[11px] uppercase tracking-wider text-ink-soft underline-offset-4 hover:text-ink hover:underline"
        >
          Undo
        </button>
      )}
      <button
        type="button"
        onClick={() => void controls.reroll()}
        disabled={loading}
        aria-label={`Write new ${label}`}
        className="shrink-0 rounded-full border border-signal/60 px-3 py-1 font-mono text-[11px] uppercase tracking-wider text-signal transition-colors duration-[var(--duration-fast)] hover:bg-signal hover:text-signal-ink disabled:opacity-60"
      >
        {loading ? "Writing…" : "New take"}
      </button>
    </span>
  );
}

export function RerollError({ controls }: { controls: RerollControls }) {
  if (controls.state.kind !== "error") return null;
  return (
    <p role="alert" className="mt-3 flex flex-wrap items-center gap-3 text-sm text-signal">
      {controls.state.message}
      <button type="button" onClick={() => void controls.reroll()} className="underline underline-offset-4">
        Try again
      </button>
    </p>
  );
}
