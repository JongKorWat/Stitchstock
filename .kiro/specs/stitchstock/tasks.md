# StitchStock — Implementation Tasks

Verification commands assume the repository root and Node 22 on `PATH`.

## Phase 0 — Project and Kiro workspace
- [x] 0.1 Scaffold Next.js App Router project, pin Node 22 in `.nvmrc` and `engines` (`package.json`).
- [x] 0.2 Add strict TypeScript config with `@/*` path alias (`tsconfig.json`).
- [x] 0.3 Add ESLint flat config (`eslint.config.mjs`), Vitest config (`vitest.config.ts`), Playwright config (`playwright.config.ts`).
- [x] 0.4 Add `.gitignore` that excludes build output and secrets, and explicitly does not exclude `.kiro/`.
- [x] 0.5 Write specs (`requirements.md`, `design.md`, `tasks.md`) and steering rules in `.kiro/steering/`.
- [x] 0.6 Add hooks in `.kiro/hooks/` for unit tests on analysis save and a write guard for secret files.
  Verify: `node scripts/secret-guard.mjs < .kiro/hooks/fixtures/write-env.json; echo $?`

## Phase 1 — CSV intake
- [x] 1.1 Define shared domain types (`src/lib/types.ts`).
- [x] 1.2 Implement BOM/quote-tolerant parsing and row validation with file + row errors (`src/lib/csv.ts`).
- [x] 1.3 Unit tests for BOM, quoted comma, missing column, duplicate SKU, negative, non-numeric, empty value (`tests/unit/csv.test.ts`).
  Verify: `npx vitest run tests/unit/csv.test.ts`

## Phase 2 — Deterministic analysis
- [x] 2.1 Implement `salesChangePercent` and `stockCoverageDays` with `null` denominators (`src/lib/analysis.ts`).
- [x] 2.2 Implement matching, `new`/`missing` classification without zero fill, alert rules, severity, sorting (`src/lib/analysis.ts`).
- [x] 2.3 Implement deterministic anonymous `findingId` and formatting helpers (`src/lib/analysis.ts`, `src/lib/format.ts`).
- [x] 2.4 Unit tests: A17, zero denominators, one-sided SKUs, threshold boundaries, ordering (`tests/unit/analysis.test.ts`).
  Verify: `npx vitest run tests/unit/analysis.test.ts`

## Phase 3 — AI contract
- [x] 3.1 Define Zod request/response schemas, action catalogue, payload builder, response validator (`src/lib/ai-contract.ts`).
- [x] 3.2 Implement Anthropic adapter with forced tool call, timeout, and typed failures (`src/lib/ai-adapter.ts`).
- [x] 3.3 Implement `/api/prioritize` with enable flag, size cap, rate limit, and fallback modes (`src/app/api/prioritize/route.ts`).
- [x] 3.4 Unit tests: payload anonymity and 10-item cap, unknown id, disallowed code, too many picks, duplicates; route disabled/missing key/success/provider error/invalid output/oversize/rate limit (`tests/unit/ai-contract.test.ts`, `tests/unit/route.test.ts`).
  Verify: `npx vitest run tests/unit/ai-contract.test.ts tests/unit/route.test.ts`

## Phase 4 — Interface
- [x] 4.1 Build layout, tokens, responsive CSS, inline SVG mark (`src/app/layout.tsx`, `src/app/globals.css`, `src/components/Brand.tsx`).
- [x] 4.2 Build landing with `Load demo`, `Compare my CSVs`, file inputs, privacy explainer (`src/components/StitchStockApp.tsx`).
- [x] 4.3 Build summary cards, priority list with keyboard navigation, evidence panel with raw rows (`src/components/SummaryCards.tsx`, `PriorityList.tsx`, `EvidencePanel.tsx`).
- [x] 4.4 Build payload preview dialog and AI/rule-based badge (`src/components/PayloadPreview.tsx`).
- [x] 4.5 Add demo dataset with A17, quoted comma, new, missing, zero-sold cases (`src/lib/demo.ts`).
- [x] 4.6 Verify keyboard flow, `aria-expanded`/`aria-current`, 320 px layout.
  Verify: `npm run lint && npm run typecheck`

## Phase 5 — End-to-end
- [x] 5.1 Demo path: Load demo → A17 +100% and 1.5 days → evidence rows from both files (`tests/e2e/stitchstock.spec.ts`).
- [x] 5.2 Malformed upload shows file name and row number (`tests/e2e/stitchstock.spec.ts`).
- [x] 5.3 Keyboard selection and mobile viewport checks (`tests/e2e/stitchstock.spec.ts`).
  Verify: `npm run build && npx playwright test`

## Phase 6 — Submission
- [x] 6.1 README with run/test instructions and privacy model.
- [x] 6.2 `LICENSE` (MIT), `.env.example`.
- [x] 6.3 `docs/kiro-usage.md` with truthful record of specs, steering, hooks, and CLI runs.
- [x] 6.4 `docs/devpost-draft.md`, `docs/demo-script.md`, `docs/submission-checklist.md`.
- [x] 6.5 Local git history, `.kiro` committed, no push.
  Verify: `npm ci && npm run lint && npm run typecheck && npm test && npm run build && npx playwright test`

## Phase 7 — Rank delta and Rule-vs-AI comparison
- [x] 7.1 Add requirements REQ-4.7 to REQ-4.9, the accessibility rules in REQ-5.2/5.3, and this phase to the spec set (`requirements.md`, `design.md`, `tasks.md`).
- [x] 7.2 Implement `computeRankDeltas` and `verifyInvariance` on top of the shared ordering (`src/lib/rank-delta.ts`).
- [x] 7.3 Show the rank-delta badge on every alert while AI picks exist, keeping plain positions in rule mode and the arrow-key/`aria-current` behaviour (`src/components/PriorityList.tsx`).
- [x] 7.4 Build the `Compare: Rule-based vs AI-ranked` toggle and the two-order view with the computed invariance strip (`src/components/StitchStockApp.tsx`, `src/components/RankCompare.tsx`, `src/app/globals.css`).
  Verify: `npm run lint && npm run typecheck`
- [x] 7.5 Unit tests for the badge table, unpicked shift, snapshot mismatch, enum failure and the deterministic tie-break; Playwright test with a mocked `/api/prioritize` response covering badges, the toggle, the strip, tap targets, and 320 px stacking, plus `docs/screenshots/06-ai-rank-delta.png` (`tests/unit/rank-delta.test.ts`, `tests/unit/triage-view.test.ts`, `tests/e2e/stitchstock.spec.ts`).
  Verify: `npm test && npm run build && npx playwright test`
- [x] 7.6 Record the Kiro CLI implementation/review session and the rank-delta demo beat in the docs (`docs/kiro-usage.md`, `docs/demo-script.md`, `docs/evidence/`).
