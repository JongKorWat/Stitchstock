# Demo video script — 2:40

Format: screen recording of the running app at 1280×800, no music, no third-party trademarks. Record in short clips so a mistake only costs one scene. Show the app working in the first 12 seconds.

| Time | Scene | On-screen text | Narration |
| --- | --- | --- | --- |
| 0:00–0:08 | Landing page, cursor moving to **Load demo** | Two weeks of sales CSVs. One minute to know what to check. | "Monday morning. Two spreadsheet exports. I don't need another dashboard, I need to know what to check first." |
| 0:08–0:14 | Click **Load demo**, results appear | StitchStock — Frankenstein, Kiroween 2026 | "This is StitchStock. Two weeks compared, in the browser." |
| 0:14–0:26 | Summary cards; hover the stockout card | 8 matched · 4 stockout risks · 4 swings · 1 new / 1 missing | "Eight SKUs matched. Four are under three days of cover, four moved more than thirty percent. One new SKU, one that disappeared." |
| 0:26–0:38 | Priority list; scroll slowly | Ranked by severity, not by sales volume | "The list is ranked by severity. A product that sold nothing has no coverage, so it doesn't get a fake percentage." |
| 0:38–0:52 | Click the **A17** stockout alert | A17: 14 → 28 units, 6 on hand | "A17 — fourteen units last week, twenty-eight this week. Six left on the shelf." |
| 0:52–1:06 | Evidence panel: metric row and table | +100% · 1.5 days · row 2 in both files | "A hundred percent up, and one and a half days of stock at this week's run rate. Last week's row two, this week's row two." |
| 1:06–1:18 | Hover the formula block | 6 ÷ (28 ÷ 7) = 1.5 days | "The formula, with the numbers substituted. No hidden model, no rounding in the middle." |
| 1:18–1:28 | Scroll to raw CSV rows | Raw rows stay in this tab | "And the raw line from each file, so anyone can check my work." |
| 1:28–1:38 | Click **AI triage**; payload dialog appears | What leaves the tab: an anonymous hash and numbers | "The AI only sees this: an anonymous finding id, the alert type, and the computed numbers. No product names, no file names, no rows." |
| 1:38–1:48 | Click **Send to AI triage**; Rule-based badge | No key configured → rule-based fallback | "In this build there's no key, so it falls back to rule-based triage. Every feature still works — the AI is a bonus, not a dependency." |
| 1:48–2:02 | New recording: upload malformed CSV (drag file, click compare) | Units sold must be a whole number | "Now the failure case. A file with a decimal in units sold. The comparison stops and names the file and the row — it doesn't guess." |
| 2:02–2:16 | Terminal: `npm test` | 57 unit tests · 5 E2E tests · no API key | "Fifty-seven unit tests and five end-to-end tests, all green without an API key." |
| 2:16–2:28 | Editor: `.kiro/specs/stitchstock/requirements.md`, then `.kiro/hooks/unit-tests-on-analysis-save.json` | Specs · steering · hooks | "Kiro specs kept the math out of the UI. A save hook runs the suite when the analysis changes, and a guard blocks writes to secret files." |
| 2:28–2:40 | Back to the results screen; slow zoom on A17 | Stitch last week to this week. | "Two files, one minute, and every call has a receipt. StitchStock." |

## Recording notes

- Zoom the browser to 110% so the table text reads on video.
- Cut all load waits; the demo path is instant, the malformed upload needs one trim.
- Do not type live in the terminal; paste the command and cut to the result.
- Keep the payload dialog on screen for at least five seconds — it is the privacy story.
- No music. If captions are added, keep them in English.
- Total target 2:35–2:40, safely under three minutes.
