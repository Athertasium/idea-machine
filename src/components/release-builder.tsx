"use client";

import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import * as z from "zod/v4";
import {
  encodeRelease,
  formatCredits,
  MAX_ENCODED_LENGTH,
  parseCredits,
  parseEmbed,
  parseLinks,
  splitDescription,
} from "@/lib/release";
import type { Ideas, Kind } from "@/lib/schema";
import { CopyButton } from "./copy-button";

const inputClass =
  "w-full rounded-md border border-rule bg-paper-raised px-3 py-2 text-[15px] focus:border-ink focus:outline-none";

function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-ink-soft">{label}</span>
      {children}
      {hint && <span className="text-xs text-ink-soft">{hint}</span>}
    </label>
  );
}

type Result =
  | { kind: "idle" }
  | { kind: "error"; message: string }
  | { kind: "ready"; url: string; title: string };

interface ReleaseBuilderProps {
  ideas: Ideas;
  kind: Kind;
  /** Selected title, shared with the titles list and feed preview. */
  titleIndex: number;
  onTitleIndexChange: (index: number) => void;
}

export function ReleaseBuilder({ ideas, kind, titleIndex, onTitleIndexChange }: ReleaseBuilderProps) {
  const initial = useMemo(() => splitDescription(ideas.description), [ideas.description]);
  const title = ideas.titles[titleIndex]?.title ?? ideas.titles[0]?.title ?? "";
  const [creator, setCreator] = useState("");
  const [tagline, setTagline] = useState(ideas.thumbnailText[0] ?? "");
  const [media, setMedia] = useState("");
  const [cover, setCover] = useState("");
  const [description, setDescription] = useState(initial.body);
  const [credits, setCredits] = useState(formatCredits(initial.credits));
  const [links, setLinks] = useState("");
  const [result, setResult] = useState<Result>({ kind: "idle" });

  const embed = parseEmbed(media);
  const mediaHint = !media.trim()
    ? "YouTube, Vimeo, Spotify or SoundCloud link (optional)."
    : embed
      ? `${embed.provider} player detected.`
      : "Not a supported link. It won't be embedded.";

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    try {
      const encoded = await encodeRelease({
        v: 1,
        kind,
        title,
        creator,
        tagline,
        description,
        hashtags: ideas.hashtags.slice(0, 10),
        credits: parseCredits(credits),
        links: parseLinks(links),
        media: embed ? media.trim() : undefined,
        cover: cover.trim() || undefined,
      });
      if (encoded.length > MAX_ENCODED_LENGTH) {
        setResult({ kind: "error", message: "That's too much text for one link. Shorten the description." });
        return;
      }
      setResult({ kind: "ready", url: `${window.location.origin}/r?d=${encoded}`, title });
    } catch (error: unknown) {
      const message =
        error instanceof z.ZodError
          ? (error.issues[0]?.path.join(".") === "cover"
              ? "Cover must be an https:// image link."
              : error.issues[0]?.message) ?? "Check the fields."
          : "Couldn't build the link. Try again.";
      setResult({ kind: "error", message });
    }
  }

  return (
    <form onSubmit={onSubmit} className="mt-4 flex flex-col gap-5 rounded-md border border-rule p-4 sm:p-6">
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Title">
          <select
            value={titleIndex}
            onChange={(e) => onTitleIndexChange(Number(e.target.value))}
            className={inputClass}
          >
            {ideas.titles.map((t, i) => (
              <option key={i} value={i}>
                {String(i + 1).padStart(2, "0")} · {t.title}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Artist or studio">
          <input
            required
            value={creator}
            onChange={(e) => setCreator(e.target.value)}
            maxLength={80}
            placeholder="Moon Static"
            className={inputClass}
          />
        </Field>
        <Field label="Tagline">
          <input value={tagline} onChange={(e) => setTagline(e.target.value)} maxLength={80} className={inputClass} />
        </Field>
        <Field label={kind === "song" ? "Track link" : "Trailer link"} hint={mediaHint}>
          <input
            type="url"
            value={media}
            onChange={(e) => setMedia(e.target.value)}
            placeholder="https://youtu.be/…"
            className={inputClass}
          />
        </Field>
        <Field label="Cover image URL" hint="Optional. A gradient is used if empty.">
          <input
            type="url"
            value={cover}
            onChange={(e) => setCover(e.target.value)}
            placeholder="https://…/cover.jpg"
            className={inputClass}
          />
        </Field>
        <Field label="Links" hint="One per line: Label | https://…">
          <textarea
            value={links}
            onChange={(e) => setLinks(e.target.value)}
            rows={3}
            placeholder={"Spotify | https://open.spotify.com/…\nInstagram | https://instagram.com/…"}
            className={`${inputClass} resize-y font-mono text-[13px]`}
          />
        </Field>
      </div>
      <Field label="About">
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={5}
          maxLength={5000}
          className={`${inputClass} resize-y leading-relaxed`}
        />
      </Field>
      <Field label="Credits" hint="One per line: Role: Name. Replace the [placeholders].">
        <textarea
          value={credits}
          onChange={(e) => setCredits(e.target.value)}
          rows={4}
          className={`${inputClass} resize-y font-mono text-[13px]`}
        />
      </Field>

      <div className="flex flex-wrap items-center gap-4">
        <button
          type="submit"
          className="rounded-md bg-ink px-5 py-3 text-sm font-medium text-paper shadow-[var(--shadow)] transition-transform duration-[var(--duration-fast)] hover:-translate-y-0.5 active:translate-y-0"
        >
          Create release page
        </button>
        {result.kind === "error" && (
          <p role="alert" className="text-sm text-signal">
            {result.message}
          </p>
        )}
      </div>

      {result.kind === "ready" && result.title !== title && (
        <p className="text-sm text-ink-soft">
          The title changed since you made the link below. Create the page again to include it.
        </p>
      )}

      {result.kind === "ready" && (
        <div className="rise flex flex-col gap-3 rounded-md bg-paper-raised p-4 shadow-[var(--shadow)] sm:flex-row sm:items-center">
          <code className="min-w-0 flex-1 truncate font-mono text-xs text-ink-soft" title={result.url}>
            {result.url}
          </code>
          <div className="flex shrink-0 gap-2">
            <CopyButton text={result.url} label="Copy link" />
            <a
              href={result.url}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full bg-signal px-3 py-1 font-mono text-[11px] uppercase tracking-wider text-signal-ink"
            >
              Open page ↗
            </a>
          </div>
        </div>
      )}
    </form>
  );
}
