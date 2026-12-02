---
inclusion: always
---
# Deterministic math steering

Every visible number comes from `src/lib/analysis.ts` or `src/lib/format.ts`. If a value is not produced there, it does not go on screen.

Formulas (do not "improve" them):

```
change_pct  = last === 0 ? null : (this - last) / last * 100
coverage    = sold === 0 ? null : on_hand / (sold / 7)
stockout    = coverage !== null && coverage < 3
swing       = both weeks && last > 0 && abs(this - last) >= 5 && abs(change_pct) >= 30
```

- `null` is rendered as `N/A`, never as 0, Infinity, or an empty cell with a hidden value.
- A SKU in one file only is `new` or `missing`; never fill the other week with 0. A missing SKU has no coverage and no alerts.
- Rounding happens only in `format.ts`; calculations and comparisons use full precision.
- Tests assert the A17 case exactly: 14 → 28, +100%, on hand 6, coverage 1.5 days.
- When a rule changes, change the requirement, the test, and the UI copy in the same commit.
- The AI path is allowed to reorder and label findings. It is never allowed to compute, estimate, or restate a metric.
