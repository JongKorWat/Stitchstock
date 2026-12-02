# Kiro usage notes

This document records what was actually done with Kiro tooling, what was written directly, and where the evidence is. It intentionally separates the two.

Environment: `kiro-cli 3.8.1`, signed in with a Google account, model `claude-sonnet-5.5` for the first attempt and `claude-haiku-5.5` for the review session.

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
| `testing.md` | Every rule needs a test; error tests assert file and row; AI rejection paths covered | 57 unit tests and 5 E2E tests, including rejection cases |

## 3. Hooks

Location: `.kiro/hooks/` (schema `v1`, `trigger` / `matcher` / `action`).

| Hook | Trigger | Action |
| --- | --- | --- |
| `unit-tests-on-analysis-save.json` | `PostFileSave` on `src/lib/(analysis\|csv\|ai-contract).ts` | `npx vitest run --reporter=dot` |
| `guard-secret-writes.json` | `PreToolUse` on write/edit tool names | `node scripts/secret-guard.mjs`; exit code 2 blocks the write |

### Verification performed

The hook commands were executed with the same stdin contract Kiro uses (JSON event on stdin), and the results were captured:

| Check | Command | Result | Evidence |
| --- | --- | --- | --- |
| Secret guard blocks `.env.local` | `node scripts/secret-guard.mjs < .kiro/hooks/fixtures/write-env.json` | exit **2**, message `Blocked a write to a secret file (.env.local)` | `docs/evidence/hook-guard-block.txt` |
| Secret guard allows `.env.example` | `node scripts/secret-guard.mjs < .kiro/hooks/fixtures/write-env-example.json` | exit **0**, no output | `docs/evidence/hook-guard-allow.txt` |
| Test-on-save hook command | `npx vitest run --reporter=dot` | exit **0**, 5 files / 57 tests passed | `docs/evidence/hook-unit-tests.txt` |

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
| Code generation | No — application code written directly |
| Kiro IDE | Not used |
