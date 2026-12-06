---
name: ladaat-private-index-reset
description: "after a commit through GIT_INDEX_FILE, unset it and reset the shared index for the committed files, or the shared index holds stale reverse diffs"
metadata:
  node_type: memory
  type: feedback
  originSessionId: 80533af3-5fb8-4bdd-8d4d-09db3750a04a
  modified: 2026-11-27T04:36:19.307Z
---

After committing through a private index (`GIT_INDEX_FILE=.git/index-…`), first `unset GIT_INDEX_FILE`, then `git reset -q HEAD -- <the committed files> kikar.html` on the shared index.

**Why:** on 27.11 I ran the reset while the variable was still exported, so it reset the private index instead. Every file I had committed stayed in the shared index at its pre-commit version, which showed up as a staged reverse diff (`MM`). Any other session committing from the shared index would have silently undone my commits.

**How to apply:**
- After every private-index commit, unset the variable, then reset on the shared index.
- Check that `git diff --cached --stat` is empty for my files.
- When a shared file such as `functions/ai/index.ts` holds another session's uncommitted hunk, commit only my hunk with `git apply --cached` and a filtered patch.
- Related: [[ladaat-commit-own-hunks]], [[kikar-split-site-src]].
