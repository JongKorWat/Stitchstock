# Demo video script — 2:44

Format: screen recording of the running app at 1280×800, no music, no third-party trademarks. Record in short clips so a mistake only costs one scene. Show the app working in the first 12 seconds.

| Time | Scene | On-screen text | Narration |
| --- | --- | --- | --- |
| 0:00–0:07 | Landing page, cursor moving to **Load demo** | Two weeks of sales CSVs. One minute to know what to check. | "Monday morning. Two spreadsheet exports. I don't need another dashboard, I need to know what to check first." |
| 0:07–0:13 | Click **Load demo**, results appear | StitchStock — Frankenstein, Kiroween 2026 | "This is StitchStock. Two weeks compared, in the browser." |
| 0:13–0:24 | Summary cards; hover the stockout card | 8 matched · 4 stockout risks · 4 swings · 1 new / 1 missing | "Eight SKUs matched. Four are under three days of cover, four moved more than thirty percent. One new SKU, one that disappeared." |
| 0:24–0:34 | Priority list; scroll slowly | Ranked by severity, not by sales volume | "The list is ranked by severity. A product that sold nothing has no coverage, so it doesn't get a fake percentage." |
| 0:34–0:46 | Click the **A17** stockout alert | A17: 14 → 28 units, 6 on hand | "A17 — fourteen units last week, twenty-eight this week. Six left on the shelf." |
| 0:46–0:58 | Evidence panel: metric row and table | +100% · 1.5 days · row 2 in both files | "A hundred percent up, and one and a half days of stock at this week's run rate. Last week's row two, this week's row two." |
| 0:58–1:08 | Hover the formula block | 6 ÷ (28 ÷ 7) = 1.5 days | "The formula, with the numbers substituted. No hidden model, no rounding in the middle." |
| 1:08–1:16 | Scroll to raw CSV rows | Raw rows stay in this tab | "And the raw line from each file, so anyone can check my work." |
| 1:16–1:26 | Click **AI triage**; payload dialog appears | What leaves the tab: an anonymous hash and numbers | "The AI only sees this: an anonymous finding id, the alert type, and the computed numbers. No product names, no file names, no rows." |
| 1:26–1:34 | Click **Send to AI triage** with no key; Rule-based badge | No key configured → rule-based fallback | "In this build there's no key, so it falls back to rule-based triage. Every feature still works — the AI is a bonus, not a dependency." |
| 1:34–1:50 | **New clip:** with a response supplied (see notes), open the priority list | #8 → #1 · **NEW TOP** · ↑2 | "When a response is allowed, the AI may only reorder the list and pick an action code. H66 jumps from eighth to first, and every row shows its old rank and new rank." |
| 1:50–2:02 | Click **Compare: Rule-based vs AI-ranked** | 0 numbers modified · 56 values compared · 7 positions changed | "Here is the proof: seven numbers per alert, fifty-six values compared, none changed. The right column is the same alerts in a different order with different action labels — and the app recomputes that on screen." |
| 2:02–2:14 | New clip: upload malformed CSV (drag file, click compare) | Units sold must be a whole number | "Now the failure case. A file with a decimal in units sold. The comparison stops and names the file and the row — it doesn't guess." |
| 2:14–2:26 | Terminal: `npm test` and `npx playwright test` | 71 unit tests · 6 E2E tests · no API key | "Seventy-one unit tests and six end-to-end tests, all green without an API key." |
| 2:26–2:36 | Editor: `.kiro/specs/stitchstock/requirements.md` (REQ-4.7), then `.kiro/hooks/unit-tests-on-analysis-save.json` | Specs · steering · hooks | "The Kiro spec said the AI may reorder but never calculate, so the rank delta and the comparison view fall out of the contract. A save hook runs the suite when the rank logic changes." |
| 2:36–2:44 | Back to the results screen; slow zoom on the H66 row | Stitch last week to this week. | "Two files, one minute, and every call has a receipt. StitchStock." |

## Recording notes

- Zoom the browser to 110% so the table text reads on video.
- Cut all load waits; the demo path is instant, the malformed upload needs one trim.
- Do not type live in the terminal; paste the command and cut to the result.
- Keep the payload dialog on screen for at least five seconds — it is the privacy story.
- **The AI-mode beat (1:34–2:02) needs a response.** Either set `ENABLE_PUBLIC_AI=true` with a key, or replay the stubbed `/api/prioritize` route used by the E2E test in a short Playwright script and record that window. Do not caption the rule-based fallback as AI mode; keep the 1:26–1:34 fallback scene and the stubbed scene visibly separate.
- The compare screenshot used in the submission is `docs/screenshots/06-ai-rank-delta.png`, captured by the same stubbed E2E run.
- No music. If captions are added, keep them in English.
- Total target 2:40–2:50, safely under three minutes.
