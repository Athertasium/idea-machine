"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { coverGradient, placeholderDuration, validateCover } from "@/lib/preview";
import type { Ideas, Kind } from "@/lib/schema";

type Device = "desktop" | "mobile";

interface CardProps {
  title: string;
  overlay: string;
  kind: Kind;
  coverUrl: string | null;
  device: Device;
}

/** Generic video-feed card (not any platform's real UI) to judge truncation and thumbnail legibility. */
function VideoCard({ title, overlay, kind, coverUrl, device }: CardProps) {
  const mobile = device === "mobile";
  return (
    <article className={mobile ? "w-full" : "w-full max-w-[22rem]"}>
      <div
        className={`relative aspect-video overflow-hidden bg-cover bg-center ${mobile ? "" : "rounded-xl"}`}
        style={{ backgroundImage: coverUrl ? `url("${coverUrl}")` : coverGradient(title) }}
      >
        {overlay && (
          <p
            className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-4 pt-10 pb-3 font-display font-semibold uppercase leading-[0.95] tracking-tight text-white [text-shadow:0_2px_12px_rgb(0_0_0/0.5)] ${
              mobile ? "text-3xl" : "text-2xl"
            }`}
          >
            {overlay}
          </p>
        )}
        <span className="absolute right-2 bottom-2 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[11px] font-medium text-white">
          {placeholderDuration(kind, title)}
        </span>
      </div>
      <div className={`flex gap-3 pt-3 ${mobile ? "px-3" : ""}`}>
        <span aria-hidden className="mt-0.5 size-9 shrink-0 rounded-full bg-signal" />
        <div className="min-w-0">
          <h3
            className={`line-clamp-2 font-sans font-semibold leading-snug text-ink ${mobile ? "text-[15px]" : "text-base"}`}
          >
            {title}
          </h3>
          <p className="mt-1 text-[13px] text-ink-soft">Your Studio · New · Just now</p>
        </div>
      </div>
    </article>
  );
}

function Chips<T extends string | number>({
  label,
  options,
  value,
  onChange,
  render,
}: {
  label: string;
  options: readonly T[];
  value: T;
  onChange: (value: T) => void;
  render: (value: T) => string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((option) => (
        <button
          key={String(option)}
          type="button"
          role="radio"
          aria-checked={value === option}
          onClick={() => onChange(option)}
          className={`rounded-full border px-3 py-1 font-mono text-[11px] uppercase tracking-wider transition-colors duration-[var(--duration-fast)] ${
            value === option
              ? "border-ink bg-ink text-paper"
              : "border-rule text-ink-soft hover:border-ink hover:text-ink"
          }`}
        >
          {render(option)}
        </button>
      ))}
    </div>
  );
}

interface FeedPreviewProps {
  ideas: Ideas;
  kind: Kind;
  /** Selected title, shared with the titles list and release builder. */
  titleIndex: number;
  onTitleIndexChange: (index: number) => void;
}

export function FeedPreview({ ideas, kind, titleIndex, onTitleIndexChange: setTitleIndex }: FeedPreviewProps) {
  const [overlayIndex, setOverlayIndex] = useState(0);
  const [device, setDevice] = useState<Device>("desktop");
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [coverError, setCoverError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  // Release the previous object URL whenever the cover changes or we unmount.
  useEffect(() => {
    return () => {
      if (coverUrl) URL.revokeObjectURL(coverUrl);
    };
  }, [coverUrl]);

  function onCover(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const check = validateCover(file);
    if (!check.ok) {
      setCoverError(check.error);
      return;
    }
    setCoverError(null);
    setCoverUrl(URL.createObjectURL(file));
  }

  const titleOptions = ideas.titles.map((_, i) => i);
  const overlayOptions = [...ideas.thumbnailText.map((_, i) => i), -1];
  const title = ideas.titles[Math.min(titleIndex, ideas.titles.length - 1)]?.title ?? "";
  const overlay = overlayIndex === -1 ? "" : (ideas.thumbnailText[overlayIndex] ?? "");

  return (
    <div className="mt-4 flex flex-col gap-6 rounded-md border border-rule p-4 sm:p-6">
      <div className="flex flex-wrap gap-x-8 gap-y-4">
        <div className="flex flex-col gap-2">
          <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-ink-soft">Screen</span>
          <Chips
            label="Screen size"
            options={["desktop", "mobile"] as const}
            value={device}
            onChange={setDevice}
            render={(d) => d}
          />
        </div>
        <div className="flex flex-col gap-2">
          <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-ink-soft">Title</span>
          <Chips
            label="Title to preview"
            options={titleOptions}
            value={titleIndex}
            onChange={setTitleIndex}
            render={(i) => String(i + 1).padStart(2, "0")}
          />
        </div>
        <div className="flex flex-col gap-2">
          <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-ink-soft">Thumbnail text</span>
          <Chips
            label="Thumbnail text"
            options={overlayOptions}
            value={overlayIndex}
            onChange={setOverlayIndex}
            render={(i) => (i === -1 ? "none" : String.fromCharCode(97 + i))}
          />
        </div>
        <div className="flex flex-col gap-2">
          <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-ink-soft">Cover</span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              className="rounded-full border border-ink px-3 py-1 text-xs font-medium transition-colors hover:bg-ink hover:text-paper"
            >
              {coverUrl ? "Change cover" : "Upload cover"}
            </button>
            {coverUrl && (
              <button
                type="button"
                onClick={() => setCoverUrl(null)}
                className="text-xs text-ink-soft underline underline-offset-4 hover:text-ink"
              >
                Remove
              </button>
            )}
          </div>
          <input
            ref={fileInput}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
            onChange={onCover}
            className="sr-only"
            tabIndex={-1}
            aria-label="Upload cover image"
          />
          <p className="text-xs text-ink-soft">
            {coverError ? (
              <span role="alert" className="text-signal">
                {coverError}
              </span>
            ) : (
              "Stays in your browser. Nothing is uploaded."
            )}
          </p>
        </div>
      </div>

      <div
        className={`flex items-start justify-center rounded-md bg-paper-raised shadow-[var(--shadow)] ${
          device === "mobile" ? "py-6" : "p-6 sm:p-8"
        }`}
      >
        {device === "mobile" ? (
          <div className="w-[min(100%,22rem)] overflow-hidden rounded-[1.75rem] border-[6px] border-ink pb-4">
            <VideoCard title={title} overlay={overlay} kind={kind} coverUrl={coverUrl} device={device} />
          </div>
        ) : (
          <VideoCard title={title} overlay={overlay} kind={kind} coverUrl={coverUrl} device={device} />
        )}
      </div>
    </div>
  );
}
