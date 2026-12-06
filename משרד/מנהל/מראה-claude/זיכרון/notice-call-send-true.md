---
name: notice-call-send-true
description: "Ladaat's notice_call only rehearses unless its args include \"send\": true"
metadata:
  node_type: memory
  type: project
  originSessionId: 2d610986-01d3-4d77-8af4-506f2c50b635
  modified: 2026-11-10T15:54:33.157Z
---

Any `public.notice_call(...)` (update-52, the site's free-text mail) must include `'send', true` in its jsonb args; otherwise the mail function only rehearses (site/functions/mail/index.ts: `dry = body.send !== true`) and nothing is sent.

**Why:** update-66's warm mail to silent members first went out without it; the manager caught it before the live run (10.11.2026, commit d0a6900).

**How to apply:** whenever SQL or code calls notice_call (or the mail function's "notice" mode), add send: true and test that the mail would really leave, not just that the call succeeds.
