---
inclusion: always
---
# Testing steering

- Pure logic gets a Vitest test in the same change. No rule ships without a test that would fail if the rule were inverted.
- Every validation error test asserts the file name and the row number, not just the message.
- Every AI boundary test covers the rejection case: unknown `finding_id`, disallowed `action_code`, too many picks, duplicates, malformed shape.
- Route tests mock `global.fetch`. No test may call the Anthropic API or require `ANTHROPIC_API_KEY`.
- Playwright covers the judge path (demo → A17 → evidence rows) and the failure path (malformed CSV → file + row), plus keyboard and 320 px layout.
- Prefer exact assertions on numbers (`+100%`, `1.5 days`) over snapshot text.
- If a test cannot run in this environment, record the exact missing dependency and keep every other check green; do not delete or skip the test silently.
