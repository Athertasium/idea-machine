import { IdeaMachine } from "@/components/idea-machine";

export default function Home() {
  return (
    <div className="relative z-10 mx-auto flex w-full max-w-7xl flex-1 flex-col px-5 pb-16 sm:px-10">
      <header className="flex flex-col gap-6 border-b-2 border-ink pt-10 pb-8 sm:pt-14">
        <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.2em] text-ink-soft">
          <span>Studio Tool · No. 02</span>
          <span className="hidden sm:inline">Songs &amp; short films → YouTube</span>
        </div>
        <h1 className="font-display text-[clamp(3rem,1.5rem+7vw,7.5rem)] leading-[0.88] font-medium tracking-[-0.03em]">
          Idea <em className="font-normal text-signal">Machine</em>
        </h1>
        <p className="max-w-xl text-base text-ink-soft sm:text-lg">
          Describe the release. Get titles, a description, hashtags and thumbnail lines you can
          paste straight into YouTube Studio.
        </p>
      </header>

      <main className="pt-10 sm:pt-14">
        <IdeaMachine />
      </main>

      <footer className="mt-20 flex justify-between border-t border-rule pt-5 font-mono text-[11px] uppercase tracking-[0.18em] text-ink-soft">
        <span>AI-written drafts</span>
        <span>Check before you publish</span>
      </footer>
    </div>
  );
}
