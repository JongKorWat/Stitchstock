# Kiroween 2026 submission checklist

Deadline: **Friday, 4 December 2026, 2:00 PM PT** (Saturday 5 December, 07:00 KST). No extensions.

## Submission form

| Field | Status | Value / action |
| --- | --- | --- |
| Project name | Ready | StitchStock |
| Category | Ready | **Frankenstein** |
| Tagline | Ready | Two weeks of sales CSVs in. A ranked, auditable list of what to check first. |
| Description | Ready | `docs/devpost-draft.md` |
| Working app URL | **TBD** | Deploy the Next.js app (no database needed). If the AI is enabled, set `ENABLE_PUBLIC_AI=true`, `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` in the host's server env. Without them the app still works rule-based. |
| Public GitHub repository | **Ready** | https://github.com/JongKorWat/Stitchstock (public, `master`) |
| Public YouTube video | **TBD** | Record from `docs/demo-script.md` (2:44), upload public, paste the link. The AI-mode beat needs a key or the stubbed route described in the script. |
| Screenshots | Ready | `docs/screenshots/01`–`06`; `06-ai-rank-delta.png` shows the rank-delta badges and the Rule-vs-AI comparison. |
| Kiro usage notes | Ready | `docs/kiro-usage.md` (also summarise in the form) |
| Team invites | N/A | Solo submission |

## Repository

- [x] Source code, assets, and setup instructions (`README.md`)
- [x] `LICENSE` file at the root (MIT), to be shown in the repo About section
- [x] `/.kiro` at the repository root
- [x] `/.kiro` **not** in `.gitignore` (`.gitignore` notes this explicitly)
- [x] No API keys, tokens, or `.env` files committed (only `.env.example`)
- [x] No pre-existing application code; third-party libraries listed and disclosed
- [x] Repository made public on GitHub — https://github.com/JongKorWat/Stitchstock
- [x] License visible in the About panel — GitHub detects `MIT License` from `/LICENSE`

## Video

- [ ] Under 3 minutes (target 2:44)
- [ ] Public on YouTube
- [ ] Shows the app running on its intended device (browser; include a 320 px view if possible)
- [ ] No unlicensed music or trademarks
- [ ] Shows a spec, a hook, or steering docs on screen (Kiro visibility)

## App verification before submission

Run from a clean checkout:

```bash
npm ci
npm run lint
npm run typecheck
npm test
npm run build
npx playwright test
```

Expected: lint and typecheck clean, **71** Vitest tests passed, build succeeded, **6** Playwright tests passed. All without `ANTHROPIC_API_KEY`.

Manual pass:

- [ ] `Load demo` → A17 shows +100% and 1.5 days; evidence shows row 2 in both files
- [ ] Malformed CSV → error names the file and row, no results rendered
- [ ] AI triage → payload dialog shows no SKU/name/file/row; cancel works with Escape
- [ ] AI mode (key or stubbed route) → rank-delta badges (`#8 → #1`, `NEW TOP`, `UNCHANGED`), and **Compare: Rule-based vs AI-ranked** reads `0 numbers modified · only priority order & allowed action codes changed`
- [ ] With public AI off → Rule-based badge, no rank badges or compare toggle, and all features working
- [ ] Keyboard only: Tab to Load demo, Enter, ArrowDown between alerts, Enter to select
- [ ] 320 px viewport: no horizontal document scroll

## Deployment notes

- Node 22 runtime.
- No environment variables are required for the demo path.
- If AI is enabled, keep `ENABLE_PUBLIC_AI=true` only for the judged deployment and keep the rate limit in place.
- The route uses in-memory rate limiting; on a multi-instance host, each instance keeps its own window.

## Post-deadline

The project locks at the deadline. Do not edit the repository, the video, or the submission after that time.
