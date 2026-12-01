/**
 * Compare a few model/setting configs on the same topics, one request at a time.
 * Usage: npx tsx --env-file=.env.local scripts/eval-models.ts [configName ...]
 * Writes docs/model-eval.md with metrics and every output for side-by-side reading.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { generateIdeas } from "../src/lib/generate";
import { createNvidiaClient, type NvidiaOptions } from "../src/lib/nvidia";
import { SYSTEM_PROMPT } from "../src/lib/prompt";
import { splitDescription } from "../src/lib/release";
import type { GenerateInput, Ideas } from "../src/lib/schema";

interface Config {
  name: string;
  model: string;
  keyEnv: "NVIDIA_API_KEY" | "KIMI_API_KEY";
  options: NvidiaOptions;
}

const NO_THINK = { chat_template_kwargs: { enable_thinking: false } };
const THINK = { chat_template_kwargs: { enable_thinking: true } };

const CONFIGS: Config[] = [
  { name: "bolt-t0.7", model: "nvidia/nemotron-3.5-bolt-e4b", keyEnv: "NVIDIA_API_KEY", options: { temperature: 0.7, extraBody: NO_THINK } },
  { name: "bolt-t1.0", model: "nvidia/nemotron-3.5-bolt-e4b", keyEnv: "NVIDIA_API_KEY", options: { temperature: 1.0, extraBody: NO_THINK } },
  { name: "bolt-t0.9-think", model: "nvidia/nemotron-3.5-bolt-e4b", keyEnv: "NVIDIA_API_KEY", options: { temperature: 0.9, extraBody: THINK } },
  { name: "lightning-t0.9", model: "nvidia/nemotron-3.5-lightning-30b-a3b", keyEnv: "NVIDIA_API_KEY", options: { temperature: 0.9, extraBody: NO_THINK } },
  { name: "mistral-large-t0.9", model: "mistralai/mistral-large-4-1t-a52b", keyEnv: "NVIDIA_API_KEY", options: { temperature: 0.9 } },
  { name: "kimi-low-t1.0", model: "moonshotai/kimi-k3.1-pro", keyEnv: "KIMI_API_KEY", options: { temperature: 1.0, extraBody: { reasoning_effort: "low" }, timeoutMs: 90_000 } },
];

const TOPICS: GenerateInput[] = [
  { kind: "song", topic: "A synthwave track about driving home at 3am after a breakup", vibe: "melancholic synthwave", language: "en" },
  { kind: "film", topic: "A lighthouse keeper discovers the light is signalling something back", vibe: "slow-burn sci-fi", language: "en" },
  { kind: "song", topic: "Monsoon in Mumbai, first rain on hot streets, chai and old radio", vibe: "lo-fi, nostalgic", language: "hinglish" },
];

const PAUSE_MS = 3000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function words(title: string): Set<string> {
  return new Set(title.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? []);
}

/** 1 = titles share no words, 0 = identical. Mean pairwise Jaccard distance. */
function titleVariety(titles: string[]): number {
  let total = 0;
  let pairs = 0;
  for (let i = 0; i < titles.length; i++) {
    for (let j = i + 1; j < titles.length; j++) {
      const a = words(titles[i]!);
      const b = words(titles[j]!);
      const inter = [...a].filter((w) => b.has(w)).length;
      const union = new Set([...a, ...b]).size || 1;
      total += 1 - inter / union;
      pairs++;
    }
  }
  return pairs ? total / pairs : 0;
}

interface Run {
  config: string;
  topic: string;
  ok: boolean;
  ms: number;
  error?: string;
  ideas?: Ideas;
  rawHashtags?: number;
}

async function runOne(config: Config, input: GenerateInput): Promise<Run> {
  const apiKey = process.env[config.keyEnv];
  const client = createNvidiaClient(apiKey, config.model, fetch, config.options);
  // Wrap the client so we can count hashtags before cleanup.
  let rawHashtags = 0;
  const counting: typeof client = async (req) => {
    const out = await client(req);
    if (out && typeof out === "object" && "hashtags" in out && Array.isArray(out.hashtags)) {
      rawHashtags = out.hashtags.length;
    }
    return out;
  };
  const started = Date.now();
  try {
    const ideas = await generateIdeas(input, counting);
    return { config: config.name, topic: input.topic, ok: true, ms: Date.now() - started, ideas, rawHashtags };
  } catch (error) {
    return { config: config.name, topic: input.topic, ok: false, ms: Date.now() - started, error: String(error).slice(0, 160) };
  }
}

function summarise(runs: Run[]) {
  const ok = runs.filter((r) => r.ok && r.ideas);
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
  const titles = ok.flatMap((r) => r.ideas!.titles);
  return {
    ok: `${ok.length}/${runs.length}`,
    avgSec: (avg(ok.map((r) => r.ms)) / 1000).toFixed(1),
    titleLen: avg(titles.map((t) => t.length)).toFixed(0),
    over60: `${titles.filter((t) => t.tooLong).length}/${titles.length}`,
    variety: avg(ok.map((r) => titleVariety(r.ideas!.titles.map((t) => t.title)))).toFixed(2),
    tagsDropped: `${ok.reduce((n, r) => n + (r.rawHashtags ?? 0) - r.ideas!.hashtags.length, 0)}/${ok.reduce((n, r) => n + (r.rawHashtags ?? 0), 0)}`,
    descInRange: `${ok.filter((r) => {
      const n = r.ideas!.description.split(/\s+/).length;
      return n >= 110 && n <= 240;
    }).length}/${ok.length}`,
    creditsBlock: `${ok.filter((r) => splitDescription(r.ideas!.description).credits.length >= 2).length}/${ok.length}`,
    copiedExamples: titles.filter((t) => SYSTEM_PROMPT.toLowerCase().includes(`"${t.title.toLowerCase()}"`))
      .length,
  };
}

async function main() {
  const only = process.argv.slice(2);
  const configs = only.length ? CONFIGS.filter((c) => only.includes(c.name)) : CONFIGS;
  const runs: Run[] = [];

  for (const config of configs) {
    for (const topic of TOPICS) {
      const run = await runOne(config, topic);
      runs.push(run);
      console.log(`${config.name.padEnd(20)} ${run.ok ? "ok " : "ERR"} ${(run.ms / 1000).toFixed(1)}s  ${run.ok ? run.ideas!.titles[0]?.title : run.error}`);
      // Stop early on a config that can't answer at all (e.g. a stalled model).
      if (!run.ok && run.ms > 60_000) {
        console.log(`  skipping the rest of ${config.name} (timed out)`);
        break;
      }
      await sleep(PAUSE_MS);
    }
  }

  const lines: string[] = [
    "# Model evaluation",
    "",
    `Run ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC · ${TOPICS.length} topics per config, sequential.`,
    "",
    "Variety = mean pairwise word-distance between the 6 titles (1 = no shared words). Tags dropped = hashtags removed by cleanup (invented compounds, extra AI tags, duplicates).",
    "",
    "| Config | Model | OK | Avg s | Avg title len | >60 chars | Variety | Tags dropped | Desc ~120-220w | Credits block | Copied examples |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
  ];
  for (const config of configs) {
    const s = summarise(runs.filter((r) => r.config === config.name));
    lines.push(`| ${config.name} | \`${config.model}\` | ${s.ok} | ${s.avgSec} | ${s.titleLen} | ${s.over60} | ${s.variety} | ${s.tagsDropped} | ${s.descInRange} | ${s.creditsBlock} | ${s.copiedExamples} |`);
  }
  lines.push("", "## Outputs", "");
  for (const topic of TOPICS) {
    lines.push(`### ${topic.kind}: ${topic.topic} (${topic.language})`, "");
    for (const run of runs.filter((r) => r.topic === topic.topic)) {
      lines.push(`**${run.config}**${run.ok ? ` (${(run.ms / 1000).toFixed(1)}s)` : ` failed: ${run.error}`}`, "");
      if (run.ideas) {
        lines.push(...run.ideas.titles.map((t) => `- ${t.title} _(${t.angle})_`));
        const words = run.ideas.description.split(/\s+/).filter(Boolean).length;
        lines.push(
          "",
          `Hashtags: ${run.ideas.hashtags.join(" ")}`,
          "",
          `Description (${words} words):`,
          "",
          ...run.ideas.description.split("\n").map((l) => `> ${l}`),
          "",
        );
      }
    }
  }
  mkdirSync("docs", { recursive: true });
  writeFileSync("docs/model-eval.md", lines.join("\n"));
  console.log("\n" + lines.slice(6, 8 + configs.length).join("\n"));
  console.log("\nWrote docs/model-eval.md");
}

void main();
