---
name: ladaat-staging-test-threads
description: "30.11: staging holds seeded test discussions; real content for the booklet comes from the local nightly backup (build.js --backup)"
metadata:
  node_type: memory
  type: project
  originSessionId: 85612358-2fc4-4d85-823a-15aff9acd475
  modified: 2026-11-30T00:38:04.095Z
---

30.11.2026: the staging project's forum discussions are seeded test data. None of the ten that `build.js --pack` picked there exists in the live backup.

**Why:** a booklet or any content built from staging would quote invented posts as members' words.
**How to apply:** for member content use `node site/tools/booklet/build.js ... --backup` (reads `~/לדעת-גיבויים`, no live access). Before trusting staging content elsewhere, compare thread ids against the newest backup.
