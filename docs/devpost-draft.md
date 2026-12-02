# Devpost submission draft

**Project name:** StitchStock
**Category:** Frankenstein
**Tagline:** Two weeks of sales CSVs in. A ranked, auditable list of what to check first.

---

## Inspiration

The people who run purchasing and inventory for a small shop do not start their Monday with a dashboard. They start with two spreadsheet exports and a question: *what changed, and what is about to run out?*

Most tools answer with more charts. The harder problem is trust. If an assistant tells you to reorder a product, you need to know which row of which file produced that answer — and you need to be sure that a SKU missing from one file was not silently treated as zero.

StitchStock is built around that boundary: **the browser owns the arithmetic, and the AI is only allowed to point at findings the browser already proved.**

## What it does

You load last week's CSV and this week's CSV (headers `sku,name,units_sold,on_hand`), or press **Load demo**. In one screen:

- **Four summary cards:** matched SKUs, stockout risks, unusual swings, and new/missing SKUs.
- **A priority list:** coverage under three days, and sales swings of at least five units and thirty percent, ranked by a deterministic severity score.
- **Evidence for every alert:** last week / this week values with file name and record number, the formula with the numbers substituted, the threshold, the recommended action, and the raw CSV line from both files.
- **AI triage, optional:** after reviewing the exact payload, the user can ask a model to choose at most three findings and assign an action code from a closed list. The UI renders its own sentences from local numbers; the model never supplies a value.
- **Rank delta and the Rule-vs-AI proof:** after AI triage, every alert shows its rule rank and AI rank (`#8 → #1`, `NEW TOP`, `UNCHANGED`), and **Compare: Rule-based vs AI-ranked** puts both orders side by side with a computed strip — `0 numbers modified · 56 metric values compared · 2 action codes changed`, all inside the allowed enum.

Demo case: **A17 Bamboo Cutlery Set** — 14 → 28 units (**+100%**), 6 on hand, **1.5 days** of cover. The demo also includes a quoted comma in a product name, a new SKU, a missing SKU, a zero-sold SKU, a 0 → 2 SKU, and a slow mover.

## How we built it

**Frankenstein combination:** a fully local, reproducible CSV analysis engine stitched to an LLM triage layer that is deliberately not allowed to do math.

- **Next.js 16 App Router, React 19, strict TypeScript.** No database, no login, no payment.
- **Papa Parse in the browser** handles BOM, quoted commas, and Windows line endings. Validation stops the run and reports the exact file and row for missing columns, empty values, duplicate SKUs, negative counts, decimals, and misaligned rows.
- **Pure analysis functions** with tested edge cases: `last_sold = 0` yields `N/A`, `this_sold = 0` yields no coverage, and one-sided SKUs are `new` or `missing`, never zero-filled.
- **Zod at both trust boundaries:** the request schema (≤10 findings) and the model response schema (≤3 picks, existing ids, allowed action codes, no duplicates).
- **Anthropic Messages API with a forced tool call.** The tool schema is the contract; the adapter has a 12-second timeout and typed failures. The route is off unless `ENABLE_PUBLIC_AI=true`, with a 16 KiB body cap and a per-client rate limit.
- **Graceful fallback is a feature, not an error screen.** With no key, a provider error, or a model answer that fails validation, every comparison feature still works and recommendations are labelled **Rule-based**.

### Kiro features used

- **Specs:** `.kiro/specs/stitchstock/` — requirements in EARS form, a design with the error model and AI contract, and a phased task list. The spec is what kept the arithmetic out of the components.
- **Steering:** four rules — product voice, privacy, deterministic math, and testing. The privacy rule is why the payload contains only an anonymous hash and metrics; the math rule is why rounding lives in one file.
- **Hooks:** a `PostFileSave` hook runs the unit suite when `analysis.ts`, `csv.ts`, `ai-contract.ts`, `rank-delta.ts`, or `triage-view.ts` is saved, and a `PreToolUse` guard blocks writes to `.env` files other than `.env.example`. Hook commands were verified with Kiro's stdin contract (exit 2 blocks the secret write; exit 0 allows the template); the test hook command now runs 71 tests across 7 files.
- **Kiro CLI implementation:** a `claude-opus-5.5` session generated the rank-delta module, the comparison view, and their CSS from the written contract, then ran lint and typecheck clean.
- **Kiro CLI review:** read-only sessions compared the requirements with the analysis module and with the rank-delta implementation. The first caught a locale-dependent sort tie-break; the second caught that the invariant compared the same objects, which led to a snapshot captured before the AI request and a tested failure branch.

See `docs/kiro-usage.md` for the exact record of what ran through Kiro tooling and what was written directly.

## Challenges

- **Making "no data" visible.** The easiest bug in a week-over-week tool is treating a missing SKU as zero. Separating `null`, `new`, and `missing` in the data model, then testing each path, removed a whole class of wrong recommendations.
- **Keeping the AI honest.** Free-text model output invites invented numbers. A forced tool call with a closed enum, plus server-side validation against the submitted ids, makes an invalid answer a safe no-op.
- **A privacy model that is visible.** Raw CSVs stay in React state; the only network call is the one the user previews and confirms. Showing the literal JSON in a dialog is both a privacy control and a demo moment.
- **Testing the real path in a constrained environment.** Chromium needed system libraries that were not present; they were fetched and extracted locally, which allowed the full Playwright suite to run rather than skipping it.

## Accomplishments

- 71 unit tests and 6 end-to-end tests pass with **no API key set**.
- Every check is green: ESLint, `tsc --noEmit`, Vitest, production build, Playwright.
- The demo path reproduces the judged case exactly: A17 +100%, 1.5 days, row 2 in both files.
- The AI path is exercised without a key by intercepting `/api/prioritize` in Playwright, which also captures the rank-delta screenshot.
- The failure path is demonstrated: a malformed CSV names the file and row and renders no results.
- The app is usable by keyboard and holds a 320 px viewport without horizontal scrolling.

## What we learned

The most valuable Kiro artefact was not code generation; it was the written boundary. Once the requirements said "the AI may not calculate", the adapter, the payload, the validator, and the UI sentence builder all became obvious. The second lesson is that fallback paths deserve the same design attention as the happy path — a rule-based mode that is genuinely useful makes the AI a bonus rather than a dependency.

## What's next

- Multi-week trend (4–8 weeks) with the same evidence model.
- Saved column mappings for exports that use different headers.
- CSV export of the short list for a team stand-up.
- A server-side audit log that stores only finding ids and decisions — never rows.

## Built with

Next.js 16, React 19, TypeScript 5.9, Papa Parse 5.7, Zod 4, Vitest 5, Playwright 1.65, Inter (OFL), inline SVG/CSS, Kiro (specs, steering, hooks, CLI review), Anthropic Messages API (optional).

## Try it

- Working app: https://stitchstock-one.vercel.app
- Public repository: https://github.com/JongKorWat/Stitchstock
- Demo video: **TBD** (under three minutes, public on YouTube)

## Pre-existing code disclosure

No starter template and no pre-existing application code. The project uses the open-source libraries above; all application code, specs, steering, hooks, and graphics were created for this submission during the Kiroween 2026 period. All data shown is synthetic.
