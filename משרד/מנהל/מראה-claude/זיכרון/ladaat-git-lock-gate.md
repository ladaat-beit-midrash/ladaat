---
name: ladaat-git-lock-gate
description: "commit only if `lock.js take git` succeeded (chain with &&); prefer site/tools/commit-own.js; check `git show --stat` after"
metadata:
  node_type: memory
  type: feedback
  originSessionId: f53e13b0-3861-4fb6-b416-f610cac4523c
  modified: 2026-11-30T02:53:56.241Z
---

Before any private-index commit in לדעת: `node site/tools/lock.js take git ...` must succeed, chained with `&&`, never `;`. A refused lock means another session is mid-commit.

**Why:** 30.11, a `;`-chained script committed although the git lock was held by another session. The private-index commit reverted that session's files: it deleted `site/tools/commit-own.js` and 15 lines of the sync board. It had to be restored in `5c0ddfa`.

**How to apply:**
- **Only** `node site/tools/commit-own.js` (the chief, 30.11): it waits on a held lock and stops if another session's file got in.
- After every commit, run `git show --stat`: only my own files may appear.
- Related: [[ladaat-private-index-reset]], [[ladaat-commit-own-hunks]].
