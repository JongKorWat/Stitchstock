# StitchStock — Requirements

Status: Draft for implementation
Category: Kiroween 2026, Frankenstein
Product: A browser dashboard that compares two consecutive 7-day sales and inventory CSV exports and tells a small operations team what to check first.

Scope boundary: no database, no login, no payment, no server-side storage of CSV content. All judging UI and documents are in English.

## 1. CSV intake

### REQ-1.1 Two files, one comparison
WHEN the user has selected one last-week CSV and one this-week CSV and presses "Compare my CSVs" THE SYSTEM SHALL parse both files and compare them by `sku`.
WHEN the user presses "Load demo" THE SYSTEM SHALL load the built-in demo pair without a network request.

### REQ-1.2 Required schema
WHEN a file does not contain all of `sku`, `name`, `units_sold`, `on_hand` in its header THE SYSTEM SHALL halt the analysis, name the file, and report the header row (row 1) with the missing column name.

### REQ-1.3 Tolerant text handling
WHEN a file begins with a UTF-8 byte-order mark THE SYSTEM SHALL treat the first header as `sku` without a stray character.
WHEN a name field is quoted and contains a comma THE SYSTEM SHALL preserve the comma inside the field without shifting columns.

### REQ-1.4 Row-level validation
WHEN a row has an empty `sku` THE SYSTEM SHALL halt and report the file name, the row number, and the field.
WHEN a row has an empty `name` THE SYSTEM SHALL halt and report the file name, the row number, and the field.
WHEN `units_sold` or `on_hand` is not a whole number THE SYSTEM SHALL halt and report the file name, the row number, the column, and the rejected value.
WHEN `units_sold` or `on_hand` is negative THE SYSTEM SHALL halt and report it as negative rather than accepting or clamping it.
WHEN a `sku` appears more than once in the same file THE SYSTEM SHALL halt and report the duplicate row and the row of the first occurrence.
WHEN a file contains no data rows THE SYSTEM SHALL halt and report the file name at row 2.

### REQ-1.5 Complete error reporting
WHEN validation fails THE SYSTEM SHALL list every issue found across both files and SHALL NOT render any summary, priority list, or evidence for the failed run.

## 2. Deterministic analysis

### REQ-2.1 Change percentage
WHEN both files contain a SKU THE SYSTEM SHALL compute `(this_week_units_sold - last_week_units_sold) / last_week_units_sold * 100`.
WHEN `last_week_units_sold` is 0 THE SYSTEM SHALL display `N/A` and SHALL NOT display a percentage or treat it as infinite growth.

### REQ-2.2 Stock coverage
WHEN the current week contains a SKU THE SYSTEM SHALL compute daily stock coverage as `this_week_on_hand / (this_week_units_sold / 7)`.
WHEN `this_week_units_sold` is 0 THE SYSTEM SHALL display `N/A` and SHALL NOT compute coverage.

### REQ-2.3 One-sided SKUs are never zero-filled
WHEN a SKU appears only in this week's file THE SYSTEM SHALL classify it as `new`, SHALL keep last week's values empty, and SHALL NOT substitute 0.
WHEN a SKU appears only in last week's file THE SYSTEM SHALL classify it as `missing`, SHALL keep this week's values empty, and SHALL NOT substitute 0.
WHEN a SKU is `new` or `missing` THE SYSTEM SHALL NOT compute a change percentage that depends on the absent week.

### REQ-2.4 Stockout risk
WHEN a SKU has a numeric coverage AND coverage is less than 3 days THE SYSTEM SHALL raise a `stockout_risk` alert.
WHEN coverage is `N/A` THE SYSTEM SHALL NOT raise a stockout alert.

### REQ-2.5 Unusual swing
WHEN a SKU exists in both files AND `abs(this - last) >= 5` AND `abs(change_percent) >= 30` THE SYSTEM SHALL raise an `unusual_swing` alert.
WHEN either condition fails THE SYSTEM SHALL NOT raise the alert.
WHEN `last_week_units_sold` is 0 THE SYSTEM SHALL NOT raise an unusual-swing alert because the percentage is undefined.

### REQ-2.6 Ordering
WHEN multiple alerts exist THE SYSTEM SHALL order them by a deterministic severity score so that the same input always produces the same order.

## 3. Priority list and evidence

### REQ-3.1 Flow
WHEN analysis succeeds THE SYSTEM SHALL present, in order: summary cards, the priority check list, and the evidence detail of the selected alert.

### REQ-3.2 Summary cards
WHEN analysis succeeds THE SYSTEM SHALL show the number of compared SKUs, stockout risks, unusual swings, and new/missing SKUs.

### REQ-3.3 Evidence
WHEN the user selects an alert THE SYSTEM SHALL show the SKU, the last-week and this-week values with their source file names and row numbers from both files, the formula with substituted numbers, the threshold, and the recommended action.
WHEN an alert is selected THE SYSTEM SHALL make the previously selected alert distinguishable.

### REQ-3.4 Raw rows
WHEN the user views evidence THE SYSTEM SHALL show the raw CSV fields (`sku`, `name`, `units_sold`, `on_hand`) and the record number for both source files.

## 4. AI assist and privacy

### REQ-4.1 Raw CSV locality
THE SYSTEM SHALL keep raw CSV text and parsed rows in browser memory only; it SHALL NOT save them to storage, cookies, or a server, and SHALL NOT transmit them.

### REQ-4.2 Preview before send
WHEN the user presses "AI triage" THE SYSTEM SHALL first show the exact JSON payload and wait for an explicit confirmation.
THE SYSTEM SHALL include at most 10 alerts, sorted by severity, and each alert SHALL carry only a non-reversible `finding_id`, alert type, and computed metrics; it SHALL NOT include SKU, name, file name, or row numbers.

### REQ-4.3 Contract
WHEN the server route receives a payload THE SYSTEM SHALL validate it with a schema, cap it at 10 findings, and reject oversized bodies.
WHEN AI is enabled THE SYSTEM SHALL call the configured Anthropic model with a forced tool call and return at most 3 picks, each an existing `finding_id` and an action code from the allowed enum.
WHEN the model returns an unknown `finding_id`, an unknown action code, a duplicate, or more than 3 picks THE SYSTEM SHALL reject the response as invalid.

### REQ-4.4 Rendering
WHEN AI picks are accepted THE SYSTEM SHALL compose every visible sentence from the locally computed numbers and the fixed action labels; it SHALL NOT display numbers supplied by the model.

### REQ-4.5 Graceful fallback
WHEN `ENABLE_PUBLIC_AI` is not `true`, the API key is missing, the provider errors, the request times out, or the response is invalid THE SYSTEM SHALL keep all comparison features working and label recommendations `Rule-based`.

### REQ-4.6 Limits
WHEN public AI is enabled THE SYSTEM SHALL enforce a request body size limit, a per-client rate limit, and a token cap, and SHALL NOT log request content.

### REQ-4.7 Rank delta
WHEN AI triage returns accepted picks THE SYSTEM SHALL display, on every alert in the priority list, one rank-delta badge that names the alert's original Rule-based position and its AI-ranked position: `#3 → #1` with `↑2` when it moved up, `#3 → #2` with `↓1` when it moved down, `NEW TOP` when a picked alert becomes first, and `UNCHANGED` when its position is identical in both orders.
THE SYSTEM SHALL show the from-to pair (`#3 → #1`) whenever the two positions differ, and `UNCHANGED` alone when they are identical.
WHEN AI triage is not active, or returns the rule-based fallback, THE SYSTEM SHALL display only the current position and SHALL NOT display a rank-delta badge.
THE SYSTEM SHALL derive both positions from the same deterministic ordering used to render each order, and SHALL use only the `rank` field of an accepted pick as AI position input.

### REQ-4.8 Comparison view
THE SYSTEM SHALL provide a `Compare: Rule-based vs AI-ranked` toggle in the priority panel that appears whenever at least one accepted AI pick exists.
WHEN the comparison view is open THE SYSTEM SHALL show both orders side by side, and every row SHALL carry its position, SKU, alert type, the locally computed metric values, and its action label.
WHEN an action code differs from the rule-based recommendation THE SYSTEM SHALL mark that row with a visible `Action changed` label and count it.
WHEN the comparison view is open THE SYSTEM SHALL show a summary strip whose headline is computed from the invariant check in REQ-4.9 and reads `0 numbers modified · only priority order & allowed action codes changed` when the check passes.

### REQ-4.9 Invariant check
WHEN AI picks are accepted THE SYSTEM SHALL compare, per finding, all numeric values in both orders — `unitsSoldLast`, `unitsSoldThis`, `onHandThis`, `deltaUnits`, `changePct`, `coverageDays`, and `severity` — and SHALL count each value that differs.
THE SYSTEM SHALL compare the AI view against the seven-number snapshot captured client-side when the payload was shown, so a value that changes between the rule view and the AI view is counted even though both views read the same finding objects.
WHEN any compared value differs THE SYSTEM SHALL report the count, SHALL mark that finding as differing in the comparison view, and SHALL NOT display the zero-modification statement.
THE SYSTEM SHALL treat `null` as identical to `null` and SHALL render `N/A` for it in both orders.
THE SYSTEM SHALL verify that every accepted action code belongs to the closed enum, SHALL fail the invariant when one does not, and SHALL report how many action codes differ from the rule-based recommendation.

## 5. Accessibility and responsiveness

### REQ-5.1 Keyboard
THE SYSTEM SHALL expose every action to keyboard users, allow moving between alerts with arrow keys, activating with Enter or Space, and closing the payload dialog with Escape.
### REQ-5.2 Semantics
THE SYSTEM SHALL expose state with ARIA attributes (`aria-expanded`, `aria-controls`, `role="dialog"`, `aria-modal`, `aria-pressed`), and SHALL mark the selected alert with `aria-current`.
THE SYSTEM SHALL expose each rank-delta badge as text and an accessible name that states the movement, so the meaning does not depend on colour.
### REQ-5.3 Mobile
THE SYSTEM SHALL remain usable from 320 px width upward without horizontal scrolling, with tap targets of at least 44 px on every button, including the small buttons, the view toggle, and the text-button link.
WHEN the viewport is 320 px wide THE SYSTEM SHALL stack the two orders of the comparison view in one column.

## 6. Engineering constraints

### REQ-6.1 Stack
THE SYSTEM SHALL be a Next.js App Router application in strict TypeScript using Papa Parse for CSV parsing, Zod at both trust boundaries, Vitest for unit tests, and Playwright for end-to-end tests, with Node 22 pinned via `engines` and `.nvmrc`.
### REQ-6.2 CI without secrets
THE SYSTEM SHALL pass lint, type check, unit tests, production build, and E2E tests with no `ANTHROPIC_API_KEY` set; AI tests SHALL use mocked transport and be labelled as such.
### REQ-6.3 Synthetic assets
THE SYSTEM SHALL use only synthetic demo data and self-made inline SVG/CSS graphics.
