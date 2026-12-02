---
inclusion: always
---
# Privacy steering

The CSV files are the most sensitive thing in this product. They may contain supplier costs, product names that are not public, or stock levels a competitor would pay for.

Hard rules:

1. Raw CSV text and parsed rows live in React state or a local variable. Never write them to `localStorage`, `sessionStorage`, IndexedDB, cookies, a URL, a log, or a server.
2. The only network request the app makes is `POST /api/prioritize`, and only after the user has seen the exact payload and pressed the confirm button in the preview dialog.
3. That payload contains at most 10 findings, and each finding carries only: `finding_id` (local hash), alert type, and the computed metrics. No SKU, name, file name, row number, or free text.
4. The server route must not log request bodies, headers, or model output. Errors are returned as codes, not echoed content.
5. A fallback path (disabled, missing key, provider error, invalid output) must never send the raw data somewhere else to compensate.
6. Demo data is synthetic. Do not add real customer or company data to fixtures, screenshots, or docs.

When in doubt, send less. A comparison that stays local is always acceptable; a richer payload is not.
