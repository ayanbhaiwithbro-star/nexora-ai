# Nexora AI

An AI-powered command center: a JARVIS-style assistant, an image synthesis studio, a
motion/video studio, a live news feed and an intelligent idea forge — all in one dark,
console-styled web app.

Everything runs locally in the app process or in your browser. No API keys are required.

## Engines

| Area | Where | What it actually does |
| --- | --- | --- |
| JARVIS assistant | `server/lib/assistant.js` | Classifies intent, pulls real data from the other engines (system status, ideas, headlines) and returns a reply plus actions the UI executes. |
| Idea forge | `server/lib/ideas.js` | Composes ideas from a domain lexicon (problem × mechanism × audience × outcome × metric), then scores novelty, feasibility and impact. Deterministic per seed. |
| Live news | `server/lib/news.js` | Aggregates keyless public sources (Hacker News Algolia API, BBC Technology RSS, The Verge RSS) with a 90s cache. Every response reports `live`, `cache` or `fallback` per source. |
| Image studio | `client/src/lib/artEngine.js` | Synthesises real pixels from a seeded value-noise field — 4 styles, 6 palettes, deterministic fingerprints, PNG export. |
| Motion studio | `client/src/lib/motionEngine.js` | Animates the same field model in real time on a canvas and records it to a downloadable WebM clip. |

The assistant can optionally answer through a hosted model when `OPENAI_API_KEY` is set;
the response always reports which engine produced it (`local` or `cloud`).

## Run

```bash
npm install
npm run build     # builds the client into dist/
npm start         # serves the API and the built client on 0.0.0.0:$PORT (default 3000)
```

Development with hot reload:

```bash
npm run dev       # Express + Vite middleware mode
```

## Checks

```bash
npm test          # node --test tests/ — 29 assertions across engines, feeds and assistant
npm run build     # production client build
```

## API

- `GET /api/health`, `GET /api/status` — process and engine status
- `GET /api/domains` — idea domains
- `POST /api/ideas` — `{ domain, focus, count, seed }` → ranked, scored ideas
- `GET /api/news?topic=&limit=&refresh=1` — aggregated feed with per-source status
- `POST /api/assistant` — `{ message, history }` → `{ reply, intent, engine, suggestions, actions }`

## Notes

- News is labelled honestly: if every public feed fails, the UI shows bundled sample items
  and says so rather than presenting them as live.
- The image and motion studios are generative and deterministic — the same seed always
  reproduces the same artwork or frame.
