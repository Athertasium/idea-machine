# Idea Machine — Track 2 plan

**Brief (The Moon Devs, Studio Tool, Track 2):** a small app that takes a song or film topic and
returns YouTube titles, a description and hashtags, using any AI API.
**Due:** 6 Dec 2026, 05:29 · **Budget:** ~3–4 hours

## Deliverables
1. Public GitHub repo + short README (what it does, how to run it)
2. Live link (Vercel) or a 1–2 min screen recording
3. 3–5 lines on how it was built, tools used, what's next

## Stack
- Next.js (App Router) + TypeScript + Tailwind
- `@anthropic-ai/sdk` (Claude) server-side only, called from a Route Handler
- `zod` for validating request input and the model's JSON output
- Deploy: Vercel, `ANTHROPIC_API_KEY` as an env var

## Architecture
```
page.tsx (form: topic, type song|film, mood/genre, audience)
   └─ POST /api/generate  { topic, kind, mood?, audience? }
        ├─ zod-validate input (length limits)
        ├─ build prompt → Claude (JSON-only response)
        ├─ zod-validate output { titles[5], description, hashtags[10-15] }
        └─ { success, data, error }
results panel: copy buttons per title / description / hashtags, "regenerate"
```

## Milestones
- [x] M0 Scaffold Next.js app, install SDK + zod, env template
- [x] M1 `src/lib/schema.ts` (input/output schemas) + `src/lib/prompt.ts`
- [x] M2 `src/app/api/generate/route.ts` with error handling + simple rate limit
- [x] M3 UI: form, loading state, results with copy-to-clipboard
- [x] M4 Tests (vitest): 21 tests, ~95% coverage of `src/lib`
- [x] M5a GitHub repo, CI (lint, types, tests, build), Vercel deploy: https://idea-machine-ashen.vercel.app
- [ ] M5b Record demo, submit form
- [x] M6a Feed preview (desktop/mobile card, local cover)
- [x] M6b Release page at /r (link-encoded, embeds, credits, OG tags)
- [x] M7 Quality pass: hashtag rules + cleanup, title examples, riff on a title, EN/HI/Hinglish
- [ ] Discord announce: deliberately left out to keep the tool focused (listed under "what's next")

## "Go further" ideas
- Title scoring (hook strength, length for YouTube truncation at ~60 chars)
- Thumbnail text suggestions + chapter/timestamp template for the description
- Tone presets (cinematic, lo-fi, hype) and language selector
- Save history in localStorage; export everything as one copy-ready block
- Streaming response so results appear as they generate
