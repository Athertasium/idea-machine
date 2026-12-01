# Choosing the model and settings

Idea Machine writes creative copy, so the model was picked by comparing real outputs, not by
benchmark. All candidates run on NVIDIA's API catalog (free tier). The harness is
[`scripts/eval-models.ts`](../scripts/eval-models.ts) (`npm run eval`); the latest raw outputs
are in [`model-eval.md`](model-eval.md).

**Method:** the same 3 topics (an English song, an English short film and a Hinglish song) per
config, one request at a time with a pause between, to stay well inside rate limits. Each run
is scored automatically (latency, valid JSON, title length, title variety, hashtags dropped by
cleanup, description length, credits block present, titles copied from the prompt's examples),
then the outputs are read side by side.

## Round 1: models and settings

| Config | Avg time | Result |
| --- | --- | --- |
| Nemotron 3.5 Bolt, temp 0.7, thinking off | 3.6 s | Reliable but flat ("Melancholy Synthwave Drive") |
| Bolt, temp 1.0 | 3.5 s | Slightly livelier, same speed |
| Bolt, temp 0.9, thinking on | 11.9 s | Better Hinglish, but 3x slower; not worth it for short copy |
| **Nemotron 3.5 Lightning 30B, temp 0.9** | 4.5 s | Most creative: "Signal Fade", "One Last Mile", "When the Light Blinked" |
| Mistral Large 4 | timeout (40 s) | Too slow on the free tier |
| Kimi K3.1 Pro, effort low | ~160 s | Queued ~159 s before answering; impossible inside a 60 s serverless limit |

## What the comparison exposed (and fixes)

1. **Models copied the prompt's example titles verbatim.** The "good title" examples now come
   from unrelated releases. The small model still copied one, which is another reason to use
   the larger model; the eval checks for this.
2. **Descriptions skipped the requested layout** (one paragraph, no credits, no subscribe line),
   which also broke credit-splitting on the release page. The description is now requested as
   structured fields (`hook`, `body`, `credits[]`, `subscribe`) and assembled in code. After the
   change, both models produced the credits block 3 times out of 3.

## Round 2: after the fixes

| Config | Avg time | Credits block | Copied examples | Sample titles |
| --- | --- | --- | --- | --- |
| Bolt, temp 1.0 | 4.5 s | 3/3 | yes ("Nobody Told The Tide") | "Three AM Drive Home", "Lighthouse Signals Back Film" |
| **Lightning 30B, temp 0.9** | 5-12 s | 3/3 | none | "I Used to Know My Way Home", "What the Lighthouse Saw", "Rainy Days, Old Frequency" |

## Decision

- **Model:** `nvidia/nemotron-3.5-lightning-30b-a3b`. It's clearly more original for a few
  seconds more per take.
- **Temperature:** 0.9 for full takes, 1.0 for riffs (variations should wander more).
- **Thinking/reasoning:** off. It tripled latency without improving short-form copy.
- Everything is configurable: `NVIDIA_MODEL`, and `NVIDIA_REASONING_EFFORT` for models that
  support it.
