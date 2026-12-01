import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { coverGradient } from "@/lib/preview";
import { decodeRelease, parseEmbed, type Embed, type Release } from "@/lib/release";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

async function readRelease(searchParams: SearchParams): Promise<Release | null> {
  const { d } = await searchParams;
  return decodeRelease(typeof d === "string" ? d : null);
}

export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  const release = await readRelease(searchParams);
  if (!release) return { title: "Release not found · Idea Machine", robots: { index: false } };

  const title = `${release.title} · ${release.creator}`;
  const description = (release.tagline || release.description.split("\n")[0] || "").slice(0, 200);
  const images = release.cover ? [{ url: release.cover }] : undefined;
  return {
    title,
    description,
    robots: { index: false },
    openGraph: { title, description, images, type: release.kind === "song" ? "music.song" : "video.movie" },
    twitter: { card: images ? "summary_large_image" : "summary", title, description, images },
  };
}

function Player({ embed, title }: { embed: Embed; title: string }) {
  const common = {
    src: embed.src,
    title: `${embed.provider} player: ${title}`,
    loading: "lazy" as const,
    referrerPolicy: "strict-origin-when-cross-origin" as const,
    allow: "autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture",
    allowFullScreen: true,
    sandbox: "allow-scripts allow-same-origin allow-popups allow-presentation",
  };
  return embed.shape === "video" ? (
    <div className="aspect-video w-full overflow-hidden rounded-md bg-black shadow-[var(--shadow)]">
      <iframe {...common} className="size-full" />
    </div>
  ) : (
    <iframe {...common} height={embed.height} className="w-full rounded-md" />
  );
}

function Cover({ release }: { release: Release }) {
  return (
    <div
      className="relative aspect-square w-full overflow-hidden rounded-md shadow-[var(--shadow)]"
      style={{ backgroundImage: coverGradient(release.title) }}
    >
      {release.cover ? (
        // eslint-disable-next-line @next/next/no-img-element -- arbitrary user-provided host; next/image would need a remote allowlist
        <img
          src={release.cover}
          alt={`Cover art for ${release.title}`}
          referrerPolicy="no-referrer"
          className="size-full object-cover"
        />
      ) : (
        <span className="absolute inset-0 flex items-end p-6 font-display text-4xl leading-[0.9] font-semibold text-white/90 uppercase sm:text-5xl">
          {release.tagline || release.title}
        </span>
      )}
    </div>
  );
}

async function ReleaseView({ searchParams }: { searchParams: SearchParams }) {
  const release = await readRelease(searchParams);
  if (!release) return <BrokenLink />;

  const embed = parseEmbed(release.media);
  const kindLabel = release.kind === "song" ? "New single" : "New short film";

  return (
    <article className="flex flex-col gap-14">
      <header className="grid items-end gap-8 md:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] md:gap-12">
        <Cover release={release} />
        <div className="flex flex-col gap-5">
          <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-signal">{kindLabel}</span>
          <h1 className="font-display text-[clamp(2.5rem,1.2rem+5vw,5.5rem)] leading-[0.92] font-medium tracking-[-0.025em] text-balance">
            {release.title}
          </h1>
          <p className="text-lg text-ink-soft">
            by <span className="font-medium text-ink">{release.creator}</span>
          </p>
          {release.tagline && release.cover && (
            <p className="font-mono text-sm uppercase tracking-[0.14em]">{release.tagline}</p>
          )}
          {release.links.length > 0 && (
            <ul className="flex flex-wrap gap-2 pt-2">
              {release.links.map((link) => (
                <li key={link.url}>
                  <a
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="inline-flex items-center gap-2 rounded-full border border-ink px-4 py-2 text-sm font-medium transition-colors duration-[var(--duration-fast)] hover:bg-ink hover:text-paper"
                  >
                    {link.label}
                    <span aria-hidden>↗</span>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      </header>

      {embed && (
        <section aria-label={release.kind === "song" ? "Listen" : "Watch"} className="flex flex-col gap-3">
          <h2 className="font-mono text-[11px] uppercase tracking-[0.2em] text-ink-soft">
            {release.kind === "song" ? "Listen" : "Watch"} · {embed.provider}
          </h2>
          <Player embed={embed} title={release.title} />
        </section>
      )}

      <div className="grid gap-12 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        {release.description && (
          <section aria-label="About">
            <h2 className="border-b border-ink pb-2 font-display text-xl font-medium">About</h2>
            <p className="mt-4 whitespace-pre-line text-[17px] leading-relaxed">{release.description}</p>
            {release.hashtags.length > 0 && (
              <p className="mt-6 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[13px] text-ink-soft">
                {release.hashtags.map((tag) => (
                  <span key={tag}>{tag}</span>
                ))}
              </p>
            )}
          </section>
        )}

        {release.credits.length > 0 && (
          <section aria-label="Credits">
            <h2 className="border-b border-ink pb-2 font-display text-xl font-medium">Credits</h2>
            <dl className="mt-2">
              {release.credits.map((credit, i) => (
                <div key={`${credit.role}-${i}`} className="grid grid-cols-[8rem_1fr] gap-4 border-b border-rule py-3">
                  <dt className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-soft pt-0.5">
                    {credit.role}
                  </dt>
                  <dd>{credit.name}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}
      </div>
    </article>
  );
}

function BrokenLink() {
  return (
    <div className="flex flex-col items-start gap-4 py-20">
      <h1 className="font-display text-4xl">This release link is broken.</h1>
      <p className="max-w-md text-ink-soft">
        It may have been cut off when it was copied. Ask for the full link, or make a new page.
      </p>
      <Link href="/" className="font-mono text-xs uppercase tracking-wider text-signal underline underline-offset-4">
        Open Idea Machine
      </Link>
    </div>
  );
}

function ReleaseSkeleton() {
  return (
    <div className="grid gap-8 md:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] md:gap-12" aria-busy="true">
      <div className="skeleton aspect-square w-full" />
      <div className="flex flex-col justify-end gap-4">
        <div className="skeleton h-3 w-24" />
        <div className="skeleton h-14 w-4/5" />
        <div className="skeleton h-5 w-40" />
      </div>
    </div>
  );
}

export default function ReleasePage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col px-5 pb-16 sm:px-10">
      <div className="flex items-center justify-between border-b border-rule py-5 font-mono text-[11px] uppercase tracking-[0.2em] text-ink-soft">
        <span>Release</span>
        <Link href="/" className="hover:text-ink">
          Made with Idea Machine
        </Link>
      </div>
      <main className="pt-10 sm:pt-14">
        <Suspense fallback={<ReleaseSkeleton />}>
          <ReleaseView searchParams={searchParams} />
        </Suspense>
      </main>
    </div>
  );
}
