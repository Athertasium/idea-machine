# Idea Machine

[![CI](https://github.com/Athertasium/idea-machine/actions/workflows/ci.yml/badge.svg)](https://github.com/Athertasium/idea-machine/actions/workflows/ci.yml)

**Live:** https://idea-machine-ashen.vercel.app

Describe a new song or short film, and Idea Machine writes the YouTube copy for it with an LLM
(NVIDIA Nemotron by default, Claude as a fallback):

- **6 titles**, each from a different angle (emotional hook, keyword-led, quote-style, …), with a
  length meter that flags titles YouTube will likely truncate (~60 chars)
- **Riff on any title**: 5 close variations of the one you liked, as many rounds as you want
- **English, Hindi or Hinglish** output
- **A description**: preview lines that work above "…more", a short paragraph, a credits block
  with `[placeholders]`, and a subscribe line
- **8–15 hashtags**: lowercase, real search tags (run-on invented compounds are dropped, at most
  one AI tag)
- **3 thumbnail text lines**
- **New take** on the description, hashtags or thumbnail text alone, with Undo, so the titles
  you like stay put
- **Recent**: the last 10 generations (including riffs and re-rolls) are kept in your browser
  and reopen with one click. Nothing is stored on a server
- Copy buttons on everything, plus **Copy everything** as one block
- **Feed preview**: any title + thumbnail line on a mock video card, desktop or phone, with
  your own cover (stays in the browser), to judge truncation before publishing
- **Release page**: turn the copy into a shareable one-page site (cover, YouTube / Vimeo /
  Spotify / SoundCloud player, credits, links) at `/r?d=…`. The whole page is compressed into
  the link, so there is nothing to host and no database

Built for The Moon Devs Studio Tool brief (Track 2: Idea machine).

## Run locally

```bash
npm install
cp .env.example .env.local   # then paste your NVIDIA_API_KEY
npm run smoke                # optional: checks the key against the NVIDIA endpoint
npm run dev
```

Open http://localhost:3000. Tip: <kbd>Ctrl</kbd>+<kbd>Enter</kbd> in the topic box submits.

| Variable | Required | Default |
| --- | --- | --- |
| `NVIDIA_API_KEY` | one of the two keys | – (get one at build.nvidia.com) |
| `NVIDIA_MODEL` | no | `nvidia/nemotron-3.5-lightning-30b-a3b` ([why](docs/model-choice.md)) |
| `NVIDIA_REASONING_EFFORT` | no | unset (thinking off) |
| `ANTHROPIC_API_KEY` | one of the two keys | – (used only if no NVIDIA key) |
| `ANTHROPIC_MODEL` | no | `claude-sonnet-5-5` |

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server |
| `npm run build` / `npm start` | Production build / serve |
| `npm test` | Unit tests (Vitest) |
| `npm run coverage` | Tests with coverage (80% threshold) |
| `npm run lint` | ESLint |
| `npm run typecheck` | Generate Next route types, then `tsc --noEmit` |
| `npm run smoke` | Check the NVIDIA key against the live endpoint |
| `npm run eval` | Compare models/settings on fixed topics, writes `docs/model-eval.md` |

## How I built it

A Next.js + TypeScript app. The topic goes to a server route that calls NVIDIA Nemotron (Claude
as a fallback), and zod validates both the input and the model's JSON. I ran a small eval to pick
the model ([results](docs/model-eval.md), [reasoning](docs/model-choice.md)), wrote 122 unit tests
and set up GitHub Actions CI and a Vercel deploy.

Beyond the brief: riff on any title, a fresh take on one section with undo, English / Hindi /
Hinglish, a YouTube feed preview, a shareable release page that lives entirely in the link, and
recent history in the browser.

**Tools used:** Claude Code, Next.js, TypeScript, Tailwind CSS, NVIDIA Nemotron API, Anthropic
Claude API, Zod, Vitest, GitHub Actions, Vercel.

## How it works

```
Browser ──POST /api/generate {topic, kind, vibe, language}──▶ Route handler
        ──POST /api/riff     {…, title}                    ──▶   ├─ rate limit (20/min per IP, 100/min overall)
        ──POST /api/section  {…, section, title, current}  ──▶   ├─ size-cap the body, zod-validate input
                                                                ├─ NVIDIA chat completions (json_schema) or Claude messages.parse
                                                                ├─ zod-validate the model's JSON
                                                                ├─ normalize: dedupe, cap counts, fix #tags, measure titles
                                                                └─ { success, data, error }
```

- All three routes share one handler, so they validate, limit and report errors the same way.
- The API key stays on the server; the browser only talks to the `/api/*` routes.
- The model is asked for JSON matching a schema, and the reply is validated with zod, so there's
  no fragile text parsing. The description comes back as parts (hook, body, credits, CTA) and
  is laid out in code, so the format can't drift. Typical response time is 5–10 s.
- The model and settings were chosen by comparing outputs side by side, not by guesswork:
  see [docs/model-choice.md](docs/model-choice.md).
- Topic, vibe, title and the current copy sent for a new take are fenced in tags, and the system
  prompt treats them as data, not instructions.
- History lives only in `localStorage` and is validated when read back, so an edited or
  outdated entry is skipped instead of breaking the page.
- Upstream errors are mapped to friendly messages; details are logged server-side only.
- Release links are untrusted input: they're size-capped, decompressed with a byte limit and
  validated with zod. Players are built only from IDs parsed out of known hosts, links must be
  http(s), and covers must be https.

Code map: `src/lib` holds the logic (schema, prompt, normalize, section re-rolls, history, rate
limit, handler, release codec) with its tests next to it, `src/components` the UI,
`src/app/api/{generate,riff,section}/route.ts` the API and `src/app/r/page.tsx` the release page.

## Deploy (Vercel)

1. Push to GitHub and import the repo in Vercel.
2. Add `NVIDIA_API_KEY` under Project → Settings → Environment Variables.
3. Deploy.

## What's next

- Stream results so titles appear while the description is still being written
- Title scoring beyond length: hook strength, keywords, curiosity
- Tone presets (cinematic, lo-fi, hype)
- A Discord bot that announces new uploads (kept out of this version to keep the tool focused)
