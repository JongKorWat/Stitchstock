# Kiro usage notes

This document records what was actually done with Kiro tooling, what was written directly, and where the evidence is. It intentionally separates the two.

Environment: `kiro-cli 3.8.1`, signed in with a Google account, model `claude-sonnet-5.5` for the first attempt, `claude-haiku-5.5` for the first review, and `claude-opus-5.5` for the rank-delta implementation and review sessions on 2026-12-02.

## 1. Specs

Location: `.kiro/specs/stitchstock/`

| File | Contents |
| --- | --- |
| `requirements.md` | 6 feature areas, EARS acceptance criteria, exact formulas, privacy and CI constraints |
| `design.md` | Architecture, data model, error model, AI contract, route status table, testing strategy, trade-offs |
| `tasks.md` | Ordered checklist by phase, each task naming the file and the verification command |

**How they were produced.** The first attempt used a non-interactive Kiro CLI session (`kiro-cli chat --no-interactive --model claude-sonnet-5.5 --trust-tools=fs_read,fs_write`) to write all three files from the hackathon brief. The session read the brief and `package.json`, then hit the 280-second shell budget before writing. The shared CLI login subsequently expired, so the three documents were written directly in the repository in Kiro's spec structure, against the brief and the design decisions taken during implementation. They are not a transcript of a Kiro run.

## 2. Steering

Location: `.kiro/steering/`

| File | Rule it enforces | Where it shows in the product |
| --- | --- | --- |
| `product.md` | Plain operations voice, evidence before recommendation, English only | No marketing copy; every alert carries its formula and rows |
| `privacy-and-data.md` | Raw rows never leave React state; payload has no SKU/name/file/row; no content logging | `toAiPayload` drops identity fields; route returns reason codes only |
| `deterministic-math.md` | Exact formulas; `null` instead of zero fill; round only at display | `salesChangePercent` / `stockCoverageDays` return `null`; `format.ts` owns rounding |
| `testing.md` | Every rule needs a test; error tests assert file and row; AI rejection paths covered | 71 unit tests and 6 E2E tests, including rejection cases |

## 3. Hooks

Location: `.kiro/hooks/` (schema `v1`, `trigger` / `matcher` / `action`).

| Hook | Trigger | Action |
| --- | --- | --- |
| `unit-tests-on-analysis-save.json` | `PostFileSave` on `src/lib/(analysis\|csv\|ai-contract\|rank-delta\|triage-view).ts` | `npx vitest run --reporter=dot` |
| `guard-secret-writes.json` | `PreToolUse` on write/edit tool names | `node scripts/secret-guard.mjs`; exit code 2 blocks the write |

### Verification performed

The hook commands were executed with the same stdin contract Kiro uses (JSON event on stdin), and the results were captured:

| Check | Command | Result | Evidence |
| --- | --- | --- | --- |
| Secret guard blocks `.env.local` | `node scripts/secret-guard.mjs < .kiro/hooks/fixtures/write-env.json` | exit **2**, message `Blocked a write to a secret file (.env.local)` | `docs/evidence/hook-guard-block.txt` |
| Secret guard allows `.env.example` | `node scripts/secret-guard.mjs < .kiro/hooks/fixtures/write-env-example.json` | exit **0**, no output | `docs/evidence/hook-guard-allow.txt` |
| Test-on-save hook command | `npx vitest run --reporter=dot` (matcher now includes `rank-delta.ts`) | exit **0**, 7 files / 71 tests passed | `docs/evidence/hook-unit-tests.txt` |

**What was not observed:** automatic firing of these hooks inside a live Kiro agent session. The hooks are valid `v1` files and their commands were verified directly, but this work ran in a headless CLI/ephemeral shell, so no `PostFileSave` or `PreToolUse` event was emitted and recorded. The claim here is limited to the command behaviour.

## 4. Kiro CLI review

A read-only Kiro CLI session was run after implementation (`--trust-tools=`, content pasted into the prompt, no file writes). It compared `requirements.md` with `src/lib/analysis.ts` and returned six `MATCH` and two `GAP` bullets:

- **MATCH** for the two formulas and their `null` cases, the one-sided SKU classification, the stockout rule, the swing rule, and the summary counts.
- **GAP REQ-2.6:** `sortFindings` used `localeCompare` without a fixed locale, so tie order could differ by machine.
- **GAP REQ-3.3 (unverified):** the review did not receive `recommendation.ts`, so it could not confirm the action mapping.

The first gap was real and was fixed: ties now compare normalised SKU code units and then the alert type, with a regression test (`breaks ties by code units, not by machine locale`). The second was a limitation of the review input, not a product gap; `tests/unit/recommendation.test.ts` covers the mapping.

Full output: `docs/evidence/kiro-cli-review.txt`.

## 5. What Kiro changed in the result

- The spec structure forced the `new` / `missing` rule and the `N/A` denominators to be stated before the UI existed, which is why they are pure functions with direct tests rather than conditionals in components.
- The privacy steering rule determined the payload shape (anonymous hash + metrics only), and the preview dialog exists because the rule requires an explicit confirmation step.
- The testing steering rule is the reason error tests assert `fileName` and `row` rather than only a message, and why unknown action codes and unknown finding ids are first-class tests.
- The Kiro review caught a locale-dependent sort that unit tests had not covered.

## 6. Honest summary

| Activity | Executed with Kiro? |
| --- | --- |
| Spec documents | No — written directly after the CLI attempt timed out |
| Steering rules | No — written directly |
| Hook files | No — written directly |
| Hook command verification | Yes — commands run with Kiro's stdin contract |
| Code review of requirements vs analysis | Yes — `kiro-cli chat`, one session |
| Code generation | Partly — the rank-delta module, its two components, and its CSS were generated by `kiro-cli chat` on 2026-12-02; the original app, specs, tests, and docs were written directly |
| Kiro IDE | Not used |

## 7. Rank-delta phase — Kiro CLI implementation and review (2026-12-02)

Goal: make the AI's contribution visible — a rank-delta badge on every alert (`#8 → #1`, `NEW TOP`, `UNCHANGED`) and a `Compare: Rule-based vs AI-ranked` view that proves `0 numbers modified · only priority order & allowed action codes changed`.

**What was written directly first.** The spec additions (REQ-4.7 to REQ-4.9, the REQ-5.2/5.3 accessibility rules, design section 10, and tasks Phase 7) were written in the repository before the CLI session, so the model implemented against a fixed contract instead of inventing one.

**Session 1 — implementation.** `kiro-cli chat --model claude-opus-5.5 --trust-all-tools --trust-workspace --no-interactive` with a prompt pointing at design section 10 and the new requirements. The session read the spec, `triage-view.ts`, `recommendation.ts`, `ai-contract.ts`, `types.ts`, `format.ts`, `PriorityList.tsx`, `StitchStockApp.tsx`, and `globals.css`, then:

- created `src/lib/rank-delta.ts` (`computeRankDeltas`, `verifyInvariance`),
- created `src/components/RankCompare.tsx`,
- added the badge markup to `PriorityList.tsx`,
- added the view state, toggle, and compare rendering to `StitchStockApp.tsx`,
- added the rank-delta CSS section and its 640 px rules to `globals.css`,
- ran `npm run lint` and `npm run typecheck` (both exit 0).

It reported two of its own limits: the toggle buttons were 32 px tall (below the 44 px requirement) and the badge used `aria-label` on a plain `<span>`. Both were fixed directly afterwards (44 px; visually hidden text). Full log: `docs/evidence/kiro-cli-rank-delta-implement.txt`.

**Session 2 — read-only review.** `--trust-tools=fs_read`, same model, asked to return MATCH/GAP bullets against REQ-4.7/4.8/4.9/5.2/5.3 and design section 10. It returned 23 bullets (11 MATCH, 12 GAP). Full output: `docs/evidence/kiro-cli-rank-delta-review.txt`. The substantive gaps were fixed:

| Review gap | Fix |
| --- | --- |
| Invariant compared the same objects, so `0 numbers modified` was true by construction | `snapshotMetrics` captures the seven numbers before the request; `verifyInvariance` compares the AI view with that snapshot (failure branch covered by unit tests) |
| `holds` ignored an out-of-enum action code | `holds = numbersModified === 0 && actionCodesAllowed`; headline falls back to `— the invariant failed` |
| `orderFindings` relied on a stable sort for equal severities | explicit severity → SKU → type comparator, extracted as `compareBySeverity`, with a new ordering test |
| Compare rows showed a shortened metric line | full line (coverage, sold, on hand; change, units, delta) |
| Action change was colour-only | visible `Action changed` label, asserted in the E2E test |
| `≡ same numbers` was static | rendered only for findings in `identicalFindingIds`; otherwise `≠ numbers differ — invariant failed` |
| No `aria-current` in the compare columns | selected finding marked in both columns, asserted in the E2E test |
| Small buttons under 44 px | `.btnSmall` and `.btnLink` raised to 44 px, asserted at 320 px |
| No test that a rule-based fallback clears badges | E2E asserts 0 badges and no toggle after the fallback |
| No single-column/2-column layout assertion | E2E checks side-by-side geometry at 1280 px and stacking at 320 px |

Two review points were wording rather than code: an identical position shows `UNCHANGED` without a `from → to` pair (REQ-4.7 now states this), and severity is not printed in the compare view (it is an internal rank input; the rows show the computed metric values REQ-4.8 asks for).

**Test seam without a key.** The new E2E test intercepts `POST /api/prioritize` with `page.route` and fulfils it with a three-pick response built from the payload's own finding ids. That exercises the real client path — validation, ranking, badges, comparison view — with no API key and no network call, and it captures `docs/screenshots/06-ai-rank-delta.png`.

**Final verification after the fixes:** ESLint clean, `tsc --noEmit` clean, 71 Vitest tests passed (7 files), production build succeeded, 6 Playwright tests passed.
