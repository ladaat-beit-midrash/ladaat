---
name: ladaat-commit-id-after-commit
description: Send a commit id to the manager only after the commit command has printed it; never guess or batch the message with the commit
metadata:
  node_type: memory
  type: feedback
  originSessionId: 2fa9eb28-7a61-497a-a40c-8c058dc65f01
  modified: 2026-11-20T05:09:14.539Z
---

Write the report with a commit id only in a step after the commit has finished, copying the id from its output. Never put the message in the same batch of calls as the commit, and never write a placeholder id.

**Why:** 19-20.11.2026 I sent the manager a made-up id three times (a7c9a40, 8f0f8de, 8b6a7d1) because the message went out in the same step as the commit, and each time a correction had to follow; the manager deploys by these ids.

**How to apply:** commit, read the id in the output, then SendMessage. If a guarded commit is refused (HEAD moved), retry first and report only the id that landed. Related: [[ladaat-commit-own-hunks]].
