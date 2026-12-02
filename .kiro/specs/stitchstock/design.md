# StitchStock — Design

## 1. Summary

StitchStock is a single-page Next.js application. The browser parses two CSV files, computes a deterministic comparison, and renders a ranked list of checks. An optional server route asks a language model to choose up to three of the already-computed findings and assign an action code from a closed enum. The model never supplies numbers, SKUs, or prose that reaches the screen; the UI composes sentences from local values.

The design goal is to make the AI layer replaceable: with the route disabled, missing a key, failing, or returning invalid data, the product is still complete under rule-based recommendations.

## 2. Architecture

```
Browser (client component)
  File inputs / Load demo
    -> src/lib/csv.ts        parse + validate (Papa Parse, RFC 4180, BOM)
    -> src/lib/analysis.ts   pure comparison + alerts + severity
    -> Summary / Priority / Evidence
    -> src/lib/ai-contract.ts  payload builder + response validator
         -> POST /api/prioritize (Next.js route handler, Node runtime)
              -> src/lib/ai-adapter.ts -> api.anthropic.com (forced tool call)
         <- { mode: "ai", picks } | { mode: "rule_based", reason }
    -> src/lib/recommendation.ts  fixed action catalogue, labels, reasons
```

- Framework: Next.js 16 App Router, React 19, TypeScript strict.
- CSV: Papa Parse 5.7 with `header: true`, `skipEmptyLines: "greedy"`, header normalisation.
- Schemas: Zod 4 at the HTTP boundary and at the model-response boundary.
- Tests: Vitest 5 (node environment, pure functions + route handler), Playwright 1.65 (Chromium).
- Node: 22 pinned in `engines` and `.nvmrc`; lockfile committed.
- No database, no auth, no analytics, no third-party requests from the browser.

## 3. Data model

```ts
type SkuRow = { sku: string; name: string; unitsSold: number; onHand: number; rowNumber: number };
type Dataset = { fileName: string; rows: SkuRow[] };
type SkuStatus = "matched" | "new" | "missing";

type Finding = {
  findingId: string;              // f_ + 8 hex chars, local hash of type + normalised sku
  type: "stockout_risk" | "unusual_swing";
  sku: string; name: string; status: SkuStatus;
  severity: number;
  metrics: {
    unitsSoldLast: number | null; unitsSoldThis: number; onHandThis: number;
    deltaUnits: number | null; changePct: number | null; coverageDays: number | null;
  };
  rule: { heading: string; expression: string; threshold: string };
  rowNumbers: { last: number | null; current: number | null };
};

type ComparisonResult = {
  lastFileName: string; thisFileName: string;
  items: ComparisonRow[];
  findings: Finding[];             // sorted by severity, then sku, then type
  summary: { totalSkus: number; matched: number; newSkus: number; missingSkus: number;
             stockoutRisks: number; unusualSwings: number };
};

type RankMovement = "up" | "down" | "same" | "new_top";
type RankDelta = {
  findingId: string; sku: string;
  ruleRank: number;       // 1-based position in severity order
  displayRank: number;    // 1-based position in the rendered order
  aiRank: number | null;  // accepted pick rank, null when the AI did not pick it
  picked: boolean;
  movement: RankMovement;
  places: number;         // ruleRank - displayRank; positive = moved up
  badge: string;          // "↑2" | "↓1" | "NEW TOP" | "UNCHANGED"
  fromTo: string | null;  // "#3 → #1" when the position changed
  label: string;          // accessible sentence, e.g. "moved up 2 places, rank 3 to 1"
  actionChanged: boolean; // AI action differs from the rule-based recommendation
};

type InvarianceReport = {
  findings: number;
  metricValuesCompared: number;   // 7 numbers per finding
  numbersModified: number;        // must be 0 for AI to be allowed as a re-ranker
  positionsChanged: number;
  actionCodesChanged: number;
  actionCodesAllowed: boolean;
  holds: boolean;                 // numbersModified === 0 && actionCodesAllowed
  headline: string;
  identicalFindingIds: string[];  // findings whose seven numbers match
};

type MetricSnapshot = { findingId: string; values: (number | null)[] };
```

`rowNumber` is the 1-based record number in the file, header included: the first data row is row 2. It is derived from the record index, so quoted multi-line fields do not shift it.

## 4. CSV intake and error model

```ts
type CsvIssue = {
  fileName: string; row: number; column?: string;
  code: "MISSING_COLUMN" | "EMPTY_FILE" | "MISSING_SKU" | "MISSING_NAME"
      | "DUPLICATE_SKU" | "INVALID_NUMBER" | "NEGATIVE_NUMBER" | "PARSE_ERROR";
  message: string; value?: string;
};
type ParseResult = { ok: true; dataset: Dataset } | { ok: false; issues: CsvIssue[] };
```

Rules:

1. Strip a leading BOM, trim and lower-case header names.
2. If a required column is absent, return a `MISSING_COLUMN` issue at row 1 and stop that file.
3. For each record, validate `sku` (non-empty), `name` (non-empty), `units_sold` and `on_hand`
   (whole, non-negative; negative and non-numeric are distinct codes).
4. Duplicate detection uses `sku.trim().toUpperCase()`; the issue reports both rows.
5. All issues from both files are collected before rendering; nothing is auto-corrected or dropped.

## 5. Deterministic analysis

```
changePct(last, this)     = last === 0 ? null : (this - last) / last * 100
coverageDays(onHand, sold)= sold === 0 ? null : onHand / (sold / 7)

stockout_risk  <=> coverageDays !== null && coverageDays < 3
unusual_swing  <=> both weeks present && last > 0
                   && abs(this - last) >= 5
                   && abs(changePct) >= 30
```

One-sided SKUs are never zero-filled. A `new` SKU has no change percentage; a `missing` SKU has neither change percentage nor coverage and therefore no alert, but is counted and shown in the full table.

Severity (deterministic, used for ordering and for choosing the payload's top 10):

- stockout: `100 - coverageDays * 10` (lower coverage ranks higher)
- swing: `50 + min(49, abs(changePct) / 4)`
- tie-break: SKU ascending, then type ascending.

## 6. Findings and privacy

`findingId` is FNV-1a over `"<type>:<normalised sku>"`, rendered as `f_` plus 8 hex characters. It is stable across runs for the same SKU and alert type, contains no readable SKU, and lets the server and client refer to the same finding without exchanging identities.

The AI payload contains at most 10 findings sorted by severity:

```json
{ "findings": [ { "finding_id": "f_1a2b3c4d", "type": "stockout_risk",
  "units_sold_last": 14, "units_sold_this": 28, "on_hand_this": 6,
  "delta_units": 14, "change_pct": 100, "coverage_days": 1.5, "severity": 85 } ] }
```

No SKU, name, file name, row number, or raw text leaves the tab.

## 7. AI contract

Request validation (`AiRequestSchema`): `findings` array, 1–10 items, each field numeric and bounded, `finding_id` matching `/^f_[0-9a-f]{8}$/`, `type` in the alert enum.

Model call (`src/lib/ai-adapter.ts`):

- `POST https://api.anthropic.com/v1/messages`, `anthropic-version: 2023-06-01`.
- `model: process.env.ANTHROPIC_MODEL`, `max_tokens: 512`, `temperature: 0`.
- A single tool `submit_triage` with a JSON schema: `picks` array of at most 3 objects
  `{ finding_id, rank 1..3, action_code enum }`, forced with `tool_choice`.
- 12-second `AbortController` timeout.

Action catalogue (closed enum):

| code | label |
| --- | --- |
| `reorder_urgent` | Reorder today |
| `reorder_standard` | Place a reorder now |
| `expedite_supplier` | Ask the supplier to expedite |
| `investigate_demand_spike` | Check what drove the spike |
| `pause_replenishment` | Pause replenishment |
| `promote_overstock` | Promote to clear stock |
| `verify_stock_count` | Verify the on-hand count |

Response validation: Zod shape, at most 3 picks, ranks unique, `finding_id` must be in the submitted set, `action_code` must be in the enum. Any failure returns `INVALID_RESPONSE`; the client then shows `Rule-based`.

## 8. Route behaviour

| condition | HTTP | body |
| --- | --- | --- |
| `ENABLE_PUBLIC_AI !== "true"` | 200 | `{ mode: "rule_based", reason: "AI_DISABLED" }` |
| rate limit exceeded | 429 | `{ mode: "rule_based", reason: "RATE_LIMITED" }` |
| body larger than 16 KiB | 413 | `{ mode: "rule_based", reason: "PAYLOAD_TOO_LARGE" }` |
| schema invalid | 400 | `{ mode: "rule_based", reason: "INVALID_REQUEST" }` |
| key or model missing | 200 | `{ mode: "rule_based", reason: "AI_NOT_CONFIGURED" }` |
| provider error / timeout | 200 | `{ mode: "rule_based", reason: "API_ERROR" }` |
| invalid model output | 200 | `{ mode: "rule_based", reason: "INVALID_RESPONSE" }` |
| success | 200 | `{ mode: "ai", model, picks }` |

Limits: 16 KiB request body, 20 requests per 10 minutes per client key (`x-forwarded-for` first hop), 512 output tokens, 10 findings. The route logs nothing about content.

## 9. UI flow

1. **Home**: headline, `Load demo`, `Compare my CSVs`, two labelled file inputs, privacy note, three-step explainer.
2. **Summary**: four cards — compared SKUs, stockout risks, unusual swings, new/missing.
3. **Priority list**: one row per alert with type chip, SKU, headline metric, action label, an AI/rule badge, and — in AI mode — a rank-delta badge (`#3 → #1`, `NEW TOP`, `UNCHANGED`). Arrow keys move focus; Enter/Space selects. The panel header can switch to **Compare: Rule-based vs AI-ranked**: an invariance strip (`0 numbers modified · only priority order & allowed action codes changed`) above two ordered lists.
4. **Evidence**: before/after table with file names and row numbers, substituted formula, threshold, recommendation reason, and the raw fields of both rows.
5. **Payload preview**: modal with the exact JSON, count, privacy statement, `Send` and `Cancel`.
6. **Errors**: file name, row, column, rejected value per issue, with `Try again`.

The demo dataset includes A17 (14 → 28 units, +100%, 6 on hand, 1.5 days), a quoted comma name, a new SKU, a missing SKU, a zero-sold SKU, a 0 → 2 SKU (percentage N/A), and a slow mover.

## 10. Rank delta and the Rule-vs-AI proof

Two pure functions in `src/lib/rank-delta.ts` turn an accepted pick list into the visible proof.

**Ordering.** `orderFindings(findings, picks)` is the single ordering used by the list, the comparison view, and the delta computation. Picked findings come first in `rank` order; the rest use the same deterministic comparator as the analysis sort — severity descending, then normalised SKU by code unit, then alert type — so equal severities cannot depend on input order or locale. `ruleRank` is the position with an empty pick list, `displayRank` is the position with the accepted picks.

**Delta.** For every finding: `places = ruleRank - displayRank`.

| condition | movement | badge | `fromTo` |
| --- | --- | --- | --- |
| picked, `displayRank === 1`, `ruleRank !== 1` | `new_top` | `NEW TOP` | `#3 → #1` |
| `places > 0` | `up` | `↑2` | `#3 → #1` |
| `places < 0` | `down` | `↓1` | `#2 → #3` |
| `places === 0` | `same` | `UNCHANGED` | `null` |

A badge is rendered only while accepted AI picks exist; the plain severity position is shown otherwise. The accessible name states the movement in words.

**Invariant.** `snapshotMetrics(findings)` captures seven numbers per finding in rule order before the AI request: `unitsSoldLast`, `unitsSoldThis`, `onHandThis`, `deltaUnits`, `changePct`, `coverageDays`, `severity`. `verifyInvariance(findings, picks, snapshot?)` reads each finding in AI order and compares those numbers with the snapshot (or, without a snapshot, with the same finding read in rule order). `null` equals `null`; any other difference increments `numbersModified` and keeps the finding out of `identicalFindingIds`. It also counts `positionsChanged`, compares each picked `actionCode` with `recommendAction(finding).code` for `actionCodesChanged`, and checks every code with `isActionCode`. The headline is generated, not asserted:

```
holds (numbersModified === 0 && actionCodesAllowed)
  ? `${numbersModified} numbers modified · only priority order & allowed action codes changed`
  : `${numbersModified} numbers modified — the invariant failed`
```

The snapshot is what makes the check more than a tautology: both views render the same finding objects, so without a captured copy a later mutation, an accidental recompute, or an out-of-enum code could not be seen. With it, `StitchStockApp` re-checks the numbers it showed at preview time against the numbers the AI view renders.

**UI.** `PriorityList` shows the rank circle (display rank) and, beside the type chip, the delta badge and `fromTo`. The panel header carries a `viewToggle` group with two `aria-pressed` buttons: `Priority list` and `Compare: Rule-based vs AI-ranked`. The compare view (`RankCompare`) renders the invariance strip and two ordered lists — rule-based and AI-ranked — each row showing position, SKU, type, the full metric line, and action label. Rows whose action differs carry a visible `Action changed` label, and each AI row carries `≡ same numbers` only when that finding is in `identicalFindingIds` (otherwise `≠ numbers differ — invariant failed`). The selected finding is marked with `aria-current` in both columns. At 320 px the two lists stack.

No additional data leaves the tab for this feature: the proof is computed from the accepted picks and the local findings.

## 11. Testing strategy

- Unit tests call pure functions directly: A17 arithmetic, zero denominators, one-sided SKUs, alert thresholds, duplicate/missing/invalid CSV rows, payload anonymity, response validation, and the rank-delta/invariance rules (badge table, `NEW TOP`, `UNCHANGED`, unpicked shift, 0 modified numbers, action-code change count).
- Route tests import `POST`, mock `global.fetch`, and cover disabled mode, missing key, success, provider error, invalid output, oversize body, and rate limiting.
- E2E tests run against a production build: demo flow (A17 +100% and 1.5 days, evidence rows from both files), a malformed upload showing file and row, keyboard selection, mobile viewport, and an AI-mode flow with a route-intercepted `/api/prioritize` response (no key) that asserts the rank-delta badges, the comparison toggle, and the invariance strip at 1280 px and 320 px.
- No test requires an API key; live calls are never made in CI.

## 12. Trade-offs

- Papa Parse in the browser keeps raw data local and removes a server upload path entirely.
- A forced tool call is used instead of free-text JSON because it makes the model's output shape checkable and eliminates prose that could contain invented numbers.
- Rule-based triage is a first-class mode, not an error state, so judging and demos work without secrets.
- FNV-1a is not cryptographic; it is only used to make references opaque, not to protect high-entropy secrets.
