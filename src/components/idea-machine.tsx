"use client";

import { useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import {
  KINDS,
  LANGUAGES,
  LIMITS,
  type ApiResponse,
  type GenerateInput,
  type Ideas,
  type Kind,
  type Language,
} from "@/lib/schema";
import { addEntry, removeEntry, updateEntry, type HistoryEntry } from "@/lib/history";
import { HistoryList } from "./history-list";
import { Results, ResultsSkeleton } from "./results";
import { clearHistory, useHistory, writeHistory } from "./use-history";

const EXAMPLES: ReadonlyArray<{ kind: Kind; topic: string; vibe: string }> = [
  { kind: "song", topic: "A synthwave track about driving home at 3am after a breakup", vibe: "melancholic synthwave" },
  { kind: "film", topic: "A lighthouse keeper discovers the light is signalling something back", vibe: "slow-burn sci-fi" },
  { kind: "song", topic: "Monsoon in Mumbai, first rain on hot streets, chai and old radio", vibe: "lo-fi, nostalgic" },
];

const KIND_LABEL: Record<Kind, string> = { song: "Song", film: "Short film" };
const LANGUAGE_LABEL: Record<Language, string> = { en: "English", hi: "हिंदी", hinglish: "Hinglish" };

type Status =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "done"; ideas: Ideas; request: GenerateInput; id: number };

async function requestIdeas(payload: GenerateInput): Promise<Ideas> {
  const res = await fetch("/api/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  let body: ApiResponse<Ideas> | null = null;
  try {
    body = (await res.json()) as ApiResponse<Ideas>;
  } catch {
    throw new Error(`The server returned an unexpected response (${res.status}).`);
  }
  if (!body.success) throw new Error(body.error);
  return body.data;
}

export function IdeaMachine() {
  const [topic, setTopic] = useState("");
  const [kind, setKind] = useState<Kind>("song");
  const [vibe, setVibe] = useState("");
  const [language, setLanguage] = useState<Language>("en");
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const resultsRef = useRef<HTMLDivElement>(null);
  const history = useHistory();
  const activeId = status.kind === "done" ? status.id : null;

  const trimmed = topic.trim();
  const canSubmit = trimmed.length >= LIMITS.topicMin && status.kind !== "loading";

  async function run() {
    if (!canSubmit) return;
    setStatus({ kind: "loading" });
    if (window.matchMedia("(max-width: 1023px)").matches) {
      resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    try {
      const request: GenerateInput = { topic: trimmed, kind, vibe: vibe.trim(), language };
      const ideas = await requestIdeas(request);
      const id = Date.now();
      setStatus({ kind: "done", ideas, request, id });
      writeHistory((h) => addEntry(h, { id, createdAt: id, request, ideas }));
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Something went wrong.";
      setStatus({ kind: "error", message });
    }
  }

  function openEntry(entry: HistoryEntry) {
    setKind(entry.request.kind);
    setTopic(entry.request.topic);
    setVibe(entry.request.vibe);
    setLanguage(entry.request.language);
    setStatus({ kind: "done", ideas: entry.ideas, request: entry.request, id: entry.id });
    if (window.matchMedia("(max-width: 1023px)").matches) {
      resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    void run();
  }

  function onTopicKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      void run();
    }
  }

  return (
    <div className="grid gap-12 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:gap-16">
      {/* Sticky on wide screens, capped to the viewport so Recent stays reachable; px/-mx keeps focus rings unclipped. */}
      <form
        onSubmit={onSubmit}
        className="flex flex-col gap-7 lg:sticky lg:top-10 lg:-mx-2 lg:max-h-[calc(100dvh-5rem)] lg:self-start lg:overflow-y-auto lg:overscroll-contain lg:px-2 lg:pb-4"
      >
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 font-mono text-xs uppercase tracking-[0.18em] text-ink-soft">Release type</legend>
          <div role="radiogroup" className="grid grid-cols-2 rounded-full border border-ink p-1">
            {KINDS.map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={kind === k}
                onClick={() => setKind(k)}
                className={`rounded-full py-2 text-sm font-medium transition-colors duration-[var(--duration-fast)] ${
                  kind === k ? "bg-ink text-paper" : "text-ink-soft hover:text-ink"
                }`}
              >
                {KIND_LABEL[k]}
              </button>
            ))}
          </div>
        </fieldset>

        <label className="flex flex-col gap-2">
          <span className="flex items-baseline justify-between font-mono text-xs uppercase tracking-[0.18em] text-ink-soft">
            What is it about?
            <span className="tabular-nums tracking-normal">
              {topic.length}/{LIMITS.topicMax}
            </span>
          </span>
          <textarea
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            onKeyDown={onTopicKeyDown}
            maxLength={LIMITS.topicMax}
            rows={4}
            required
            placeholder={
              kind === "song"
                ? "A slow piano song about a city that never learned your name…"
                : "A courier in a flooded city delivers letters to people who no longer exist…"
            }
            className="resize-none rounded-md border border-rule bg-paper-raised p-4 font-display text-lg leading-snug shadow-[var(--shadow)] placeholder:text-ink-soft/60 focus:border-ink focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-2">
          <span className="font-mono text-xs uppercase tracking-[0.18em] text-ink-soft">
            Vibe or genre <span className="normal-case tracking-normal">(optional)</span>
          </span>
          <input
            value={vibe}
            onChange={(e) => setVibe(e.target.value)}
            maxLength={LIMITS.vibeMax}
            placeholder="dreamy indie, dark thriller, hype trap…"
            className="border-b border-rule bg-transparent py-2 text-base focus:border-ink focus:outline-none"
          />
        </label>

        <fieldset className="flex items-center justify-between gap-4">
          <legend className="sr-only">Language</legend>
          <span aria-hidden className="font-mono text-xs uppercase tracking-[0.18em] text-ink-soft">
            Language
          </span>
          <div role="radiogroup" aria-label="Language" className="flex gap-1">
            {LANGUAGES.map((l) => (
              <button
                key={l}
                type="button"
                role="radio"
                aria-checked={language === l}
                onClick={() => setLanguage(l)}
                lang={l === "hi" ? "hi" : undefined}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors duration-[var(--duration-fast)] ${
                  language === l
                    ? "border-ink bg-ink text-paper"
                    : "border-rule text-ink-soft hover:border-ink hover:text-ink"
                }`}
              >
                {LANGUAGE_LABEL[l]}
              </button>
            ))}
          </div>
        </fieldset>

        <div className="flex flex-col gap-3">
          <button
            type="submit"
            disabled={!canSubmit}
            className="group flex items-center justify-between rounded-md bg-signal px-5 py-4 text-left font-medium text-signal-ink shadow-[var(--shadow)] transition-[transform,opacity] duration-[var(--duration-fast)] hover:-translate-y-0.5 active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:translate-y-0"
          >
            <span>{status.kind === "loading" ? "Writing…" : status.kind === "done" ? "Write another take" : "Write the copy"}</span>
            <span className="font-mono text-xs opacity-80">Ctrl ↵</span>
          </button>
        </div>

        <div className="flex flex-col gap-2 border-t border-rule pt-5">
          <span className="font-mono text-xs uppercase tracking-[0.18em] text-ink-soft">Try one</span>
          <ul className="flex flex-col">
            {EXAMPLES.map((ex) => (
              <li key={ex.topic}>
                <button
                  type="button"
                  onClick={() => {
                    setKind(ex.kind);
                    setTopic(ex.topic);
                    setVibe(ex.vibe);
                  }}
                  className="w-full py-1.5 text-left text-sm text-ink-soft underline decoration-rule underline-offset-4 transition-colors hover:text-ink hover:decoration-signal"
                >
                  <span className="mr-2 font-mono text-[11px] uppercase text-signal">{KIND_LABEL[ex.kind]}</span>
                  {ex.topic}
                </button>
              </li>
            ))}
          </ul>
        </div>

        <HistoryList
          entries={history}
          activeId={activeId}
          onOpen={openEntry}
          onRemove={(id) => writeHistory((h) => removeEntry(h, id))}
          onClear={clearHistory}
        />
      </form>

      <div ref={resultsRef} className="min-w-0 scroll-mt-6">
        <p className="sr-only" role="status">
          {status.kind === "loading" ? "Writing your ideas…" : status.kind === "done" ? "Ideas ready." : ""}
        </p>
        {status.kind === "idle" && <EmptyState />}
        {status.kind === "loading" && <ResultsSkeleton />}
        {status.kind === "error" && (
          <div role="alert" className="rise rounded-md border border-signal p-5">
            <p className="font-display text-lg">That take didn&apos;t land.</p>
            <p className="mt-1 text-sm text-ink-soft">{status.message}</p>
            <button
              type="button"
              onClick={() => void run()}
              className="mt-4 font-mono text-xs uppercase tracking-wider text-signal underline underline-offset-4"
            >
              Try again
            </button>
          </div>
        )}
        {status.kind === "done" && (
          <Results
            key={status.id}
            ideas={status.ideas}
            request={status.request}
            onChange={(ideas) => writeHistory((h) => updateEntry(h, status.id, ideas))}
          />
        )}
      </div>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex h-full min-h-[22rem] flex-col justify-center gap-6 rounded-md border border-dashed border-rule p-8 sm:p-12">
      <p className="font-display text-3xl leading-tight tracking-tight text-ink-soft sm:text-4xl">
        Six titles, a description,
        <br />
        hashtags and thumbnail lines,
        <br />
        <span className="text-ink">ready to paste.</span>
      </p>
      <ol className="grid gap-3 font-mono text-xs uppercase tracking-[0.14em] text-ink-soft sm:grid-cols-3">
        <li><span className="text-signal">A</span> Titles</li>
        <li><span className="text-signal">B</span> Feed preview</li>
        <li><span className="text-signal">C</span> Description</li>
        <li><span className="text-signal">D</span> Hashtags</li>
        <li><span className="text-signal">E</span> Thumbnail text</li>
        <li><span className="text-signal">F</span> Release page</li>
      </ol>
    </div>
  );
}
