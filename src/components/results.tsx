"use client";

import type { ReactNode } from "react";
import { formatIdeasAsText } from "@/lib/format";
import { LIMITS, type GenerateInput, type Ideas, type TitleIdea } from "@/lib/schema";
import { CopyButton } from "./copy-button";
import { FeedPreview } from "./feed-preview";
import { ReleaseBuilder } from "./release-builder";
import { RiffButton, RiffList, useRiff } from "./riff";

function SectionHead({ index, title, action }: { index: string; title: string; action?: ReactNode }) {
  return (
    <div className="flex items-baseline gap-3 border-b border-ink pb-2">
      <span className="font-mono text-xs text-signal">{index}</span>
      <h2 className="font-display text-xl font-medium tracking-tight">{title}</h2>
      <div className="ml-auto">{action}</div>
    </div>
  );
}

function LengthMeter({ length }: { length: number }) {
  const ratio = Math.min(length / LIMITS.titleSoftMax, 1);
  const over = length > LIMITS.titleSoftMax;
  return (
    <div className="flex items-center gap-2" title={`${length} of ~${LIMITS.titleSoftMax} visible characters`}>
      <div className="h-1 w-16 overflow-hidden rounded-full bg-rule" aria-hidden>
        <div
          className={`h-full origin-left rounded-full ${over ? "bg-signal" : "bg-ok"}`}
          style={{ transform: `scaleX(${ratio})` }}
        />
      </div>
      <span className={`font-mono text-[11px] tabular-nums ${over ? "text-signal" : "text-ink-soft"}`}>
        {length}
        {over ? " · may truncate" : ""}
      </span>
    </div>
  );
}

function TitleRow({ idea, n, request }: { idea: TitleIdea; n: number; request: GenerateInput }) {
  const { state, riff, close } = useRiff(request, idea.title);
  return (
    <li
      className="rise group grid grid-cols-[2rem_1fr_auto] items-start gap-x-3 gap-y-1 border-b border-rule py-4 last:border-b-0"
      style={{ animationDelay: `${n * 60}ms` }}
    >
      <span className="font-mono text-sm text-ink-soft tabular-nums">{String(n + 1).padStart(2, "0")}</span>
      <p className="font-display text-lg leading-snug sm:text-xl">{idea.title}</p>
      <div className="flex gap-1.5">
        <RiffButton loading={state.kind === "loading"} onClick={() => void riff()} />
        <CopyButton text={idea.title} className="opacity-70 group-hover:opacity-100" />
      </div>
      <span />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="text-xs uppercase tracking-[0.14em] text-ink-soft">{idea.angle}</span>
        <LengthMeter length={idea.length} />
      </div>
      <RiffList state={state} onRetry={() => void riff()} onClose={close} />
    </li>
  );
}

export function Results({ ideas, request }: { ideas: Ideas; request: GenerateInput }) {
  const kind = request.kind;
  return (
    <div className="flex flex-col gap-12">
      <section aria-labelledby="titles-h">
        <SectionHead
          index="A"
          title="Titles"
          action={<CopyButton text={formatIdeasAsText(ideas)} label="Copy everything" />}
        />
        <ol>
          {ideas.titles.map((idea, i) => (
            <TitleRow key={idea.title} idea={idea} n={i} request={request} />
          ))}
        </ol>
      </section>

      <section aria-label="Feed preview" className="rise" style={{ animationDelay: "200ms" }}>
        <SectionHead index="B" title="Feed preview" />
        <FeedPreview ideas={ideas} kind={kind} />
      </section>

      <section aria-label="Description" className="rise" style={{ animationDelay: "240ms" }}>
        <SectionHead index="C" title="Description" action={<CopyButton text={ideas.description} />} />
        <p className="mt-4 whitespace-pre-line rounded-md bg-paper-raised p-5 text-[15px] leading-relaxed shadow-[var(--shadow)]">
          {ideas.description}
        </p>
      </section>

      <div className="grid gap-12 md:grid-cols-[1.4fr_1fr]">
        <section aria-label="Hashtags" className="rise" style={{ animationDelay: "320ms" }}>
          <SectionHead
            index="D"
            title="Hashtags"
            action={<CopyButton text={ideas.hashtags.join(" ")} label="Copy all" />}
          />
          <ul className="mt-4 flex flex-wrap gap-2">
            {ideas.hashtags.map((tag) => (
              <li key={tag} className="rounded-full border border-rule px-3 py-1 font-mono text-[13px]">
                {tag}
              </li>
            ))}
          </ul>
        </section>

        {ideas.thumbnailText.length > 0 && (
          <section aria-label="Thumbnail text" className="rise" style={{ animationDelay: "400ms" }}>
            <SectionHead index="E" title="Thumbnail text" />
            <ul className="mt-4 flex flex-col gap-2">
              {ideas.thumbnailText.map((line) => (
                <li
                  key={line}
                  className="flex items-center justify-between gap-3 rounded-sm bg-ink px-4 py-3 text-paper"
                >
                  <span className="font-display text-lg font-semibold uppercase tracking-tight">{line}</span>
                  <CopyButton text={line} className="border-paper/30 text-paper/70 hover:border-paper hover:text-paper" />
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <section aria-label="Release page" className="rise" style={{ animationDelay: "480ms" }}>
        <SectionHead index="F" title="Release page" />
        <p className="mt-3 text-sm text-ink-soft">
          Turn this copy into a one-page site with cover, player, credits and links. The page lives
          entirely in the link, so there&apos;s nothing to host.
        </p>
        <ReleaseBuilder ideas={ideas} kind={kind} />
      </section>
    </div>
  );
}

export function ResultsSkeleton() {
  return (
    <div className="flex flex-col gap-12" aria-busy="true" aria-label="Writing your ideas">
      <section>
        <SectionHead index="A" title="Titles" />
        <ul>
          {Array.from({ length: LIMITS.titleCount }, (_, i) => (
            <li key={i} className="grid grid-cols-[2rem_1fr] gap-3 border-b border-rule py-5">
              <span className="font-mono text-sm text-ink-soft">{String(i + 1).padStart(2, "0")}</span>
              <div className="flex flex-col gap-2">
                <div className="skeleton h-5" style={{ width: `${55 + ((i * 17) % 35)}%` }} />
                <div className="skeleton h-3 w-28" />
              </div>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <SectionHead index="B" title="Feed preview" />
        <div className="skeleton mt-4 h-56 w-full" />
      </section>
      <section>
        <SectionHead index="C" title="Description" />
        <div className="mt-4 flex flex-col gap-2">
          <div className="skeleton h-4 w-full" />
          <div className="skeleton h-4 w-11/12" />
          <div className="skeleton h-4 w-4/5" />
        </div>
      </section>
    </div>
  );
}
