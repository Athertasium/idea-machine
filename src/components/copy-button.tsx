"use client";

import { useEffect, useState } from "react";

interface CopyButtonProps {
  text: string;
  label?: string;
  className?: string;
}

export function CopyButton({ text, label = "Copy", className = "" }: CopyButtonProps) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  useEffect(() => {
    if (state === "idle") return;
    const timer = setTimeout(() => setState("idle"), 1600);
    return () => clearTimeout(timer);
  }, [state]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("failed");
    }
  }

  const buttonLabel = state === "copied" ? "Copied" : state === "failed" ? "Copy failed" : label;

  return (
    <button
      type="button"
      onClick={copy}
      aria-live="polite"
      className={`shrink-0 rounded-full border border-rule px-3 py-1 font-mono text-[11px] uppercase tracking-wider text-ink-soft transition-[color,background-color,border-color] duration-[var(--duration-fast)] hover:border-ink hover:text-ink active:scale-[0.97] ${
        state === "copied" ? "border-ok text-ok hover:border-ok hover:text-ok" : ""
      } ${className}`}
    >
      {buttonLabel}
    </button>
  );
}
