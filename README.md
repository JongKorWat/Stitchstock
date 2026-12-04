# StitchStock

**Two CSV exports. One minute. A ranked list of what to check first.**

StitchStock compares last week's and this week's sales and inventory exports, finds stockout risks and unusual sales swings, and shows the evidence behind every call — the formula, the threshold, and the row number in both files.

Built for **Kiroween 2026 — Frankenstein**, the category for stitching together technologies that do not usually meet: a fully local, reproducible CSV analysis engine and an AI triage layer that is allowed to rank findings but never to calculate a number.

![Landing screen](docs/screenshots/01-landing.png)

## Why it exists

A small operations team does not need another BI dashboard. It needs to know, on Monday morning, which three SKUs to look at before lunch. That decision requires two things that are usually traded against each other:

- **Numbers you can defend.** Coverage and change percentages must be reproducible, and a SKU that appears in only one file must be shown as new or missing — never quietly zero-filled.
- **A short list.** Someone has to decide what matters among a dozen alerts.

StitchStock keeps those separate. The browser computes everything; the AI only chooses up to three checks and an action code from a closed list. If the AI is off, slow, or wrong, the app falls back to rule-based triage with the same numbers.

## What it does

1. **Load two weeks.** Drop in `last-week.csv` and `this-week.csv`, or press **Load demo**.
2. **Read four numbers and a short list.** Matched SKUs, stockout risks, unusual swings, new/missing SKUs.
3. **Open any alert.** See last week / this week values with file name and row number, the substituted formula, the threshold, the raw CSV line, and a recommended action.
4. **Watch the AI reorder, not recalculate.** After AI triage, every alert carries a rank delta (`#8 → #1`, `NEW TOP`, `UNCHANGED`), and **Compare: Rule-based vs AI-ranked** shows both orders with a computed strip: `0 numbers modified · only priority order & allowed action codes changed`.

![AI rank delta and Rule-vs-AI comparison](docs/screenshots/06-ai-rank-delta.png)

### Rules (deterministic, unit-tested)

| Metric | Formula | Edge case |
| --- | --- | --- |
| Change | `(this_sold − last_sold) / last_sold × 100` | `last_sold = 0` → `N/A` |
| Coverage | `this_on_hand / (this_sold / 7)` | `this_sold = 0` → `N/A` |
| Stockout risk | `coverage < 3 days` | no coverage → no alert |
| Unusual swing | `abs(Δ units) ≥ 5` and `abs(change) ≥ 30%` | requires both weeks |

SKUs present in one file only are labelled `new` or `missing` and are never zero-filled.

### Demo case

`A17 Bamboo Cutlery Set`: 14 → 28 units (**+100%**), 6 on hand, **1.5 days** of cover. The demo also includes a quoted comma in a product name, a new SKU, a missing SKU, a zero-sold SKU, a 0 → 2 SKU, and a slow mover.

![Results and evidence](docs/screenshots/02-results.png)

## Privacy model

- Raw CSV text and parsed rows live in React state only. Nothing is written to `localStorage`, cookies, IndexedDB, or a server.
- The only network request the app can make is `POST /api/prioritize`, and only after the user reviews the exact payload and confirms it.
- The payload contains at most 10 findings: an anonymous `finding_id` (local hash of the alert type and SKU), the alert type, and computed metrics. No SKU, product name, file name, or row number.
- The server route logs no content and validates the model's answer against the submitted ids and a closed action-code enum.

![Payload preview](docs/screenshots/04-payload-preview.png)

## Run locally

Requires **Node.js 22** (`.nvmrc`, `engines`).

```bash
npm ci
npm run dev          # http://localhost:3000
```

Production build:

```bash
npm run build
npm run start
```

### Checks

```bash
npm run lint         # ESLint 9, flat config
npm run typecheck    # tsc --noEmit, strict
npm test             # Vitest, 90 unit tests
npm run build        # Next.js production build
npx playwright test  # 6 end-to-end tests (needs a build first)
```

Every check passes **without** an API key. AI paths are tested with a mocked transport; no test calls Anthropic.

## AI triage (optional)

AI is **off by default**. To enable it in a deployment:

```bash
ENABLE_PUBLIC_AI=true
ANTHROPIC_API_KEY=...        # server only
ANTHROPIC_MODEL=...          # e.g. a current Claude model id
```

OpenAI works as well, so a deployment only needs one of the two providers:

```bash
ENABLE_PUBLIC_AI=true
OPENAI_API_KEY=...           # server only
OPENAI_MODEL=...             # optional, defaults to gpt-4o-mini
```

Provider selection: Anthropic is called when **both** `ANTHROPIC_API_KEY` and `ANTHROPIC_MODEL` are set. Otherwise, if `OPENAI_API_KEY` is set, the route calls the OpenAI Chat Completions API with a forced function call (`submit_triage`, `temperature: 0`, 512 output tokens). Both paths use the same tool schema and the same response validation, so a switch of provider changes nothing that the UI or the privacy model relies on.

Guardrails: the route caps output at 512 tokens, rejects bodies over 16 KiB, and rate-limits each client to 20 requests per 10 minutes. The model returns at most three `{ finding_id, rank, action_code }` picks. The app validates them with Zod, checks that every id was submitted and every code is allowed, and renders its own sentences from the local numbers. Any failure — missing config, provider error, timeout, unusable answer — keeps the comparison working with a **Rule-based** badge, and the success response reports the model that actually answered.

## Project layout

```
src/
  app/
    page.tsx                 landing + results shell
    api/prioritize/route.ts  AI boundary: flag, limits, validation, fallback
    globals.css              design tokens, responsive layout
  components/                landing, summary, priority list, evidence, preview
  lib/
    csv.ts                   Papa Parse + row-level validation (file + row errors)
    analysis.ts              pure comparison, alerts, severity, finding ids
    ai-contract.ts           Zod schemas, payload builder, response validator
    ai-adapter.ts            Anthropic / OpenAI tool-call adapter (server only)
    recommendation.ts        rule-based action mapping
.kiro/
  specs/stitchstock/         requirements, design, tasks
  steering/                  product, privacy, math, testing rules
  hooks/                     analysis-save test hook, secret-write guard
tests/
  unit/                      analysis, CSV, AI contract, route, recommendations
  e2e/                       demo, malformed upload, AI fallback, keyboard, 320 px
docs/                        Kiro usage, Devpost draft, demo script, checklist
```

## Kiro usage

Specs, steering rules, and two hooks live in `.kiro/` and are committed (not ignored). See [`docs/kiro-usage.md`](docs/kiro-usage.md) for exactly what was executed with Kiro tooling and what was written directly, including the hook verification commands.

## Pre-existing code disclosure

No starter template and no pre-existing application code were used. The app is built on Next.js 16, React 19, Papa Parse, Zod, the Inter typeface, and the development tools listed in `package.json`; all application code, specs, and graphics (inline SVG/CSS) were written for this project. The demo data is synthetic.

## License

MIT — see [`LICENSE`](LICENSE).
