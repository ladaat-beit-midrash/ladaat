---
name: ladaat-commit-own-hunks
description: "Before every commit in לדעת, re-check git diff of each file; a \"changed on disk\" note means another session edited it"
metadata:
  node_type: memory
  type: feedback
  originSessionId: 2d610986-01d3-4d77-8af4-506f2c50b635
  modified: 2026-11-21T23:10:57.488Z
---

Before committing in the לדעת repo, run `git diff` on every file being committed and confirm every hunk is mine, even if I checked earlier in the turn. If a tool says a file "changed on disk since you last read it", assume another session's edits are now in it. In that case, commit only my hunks: write a patch of mine and apply it to the index, never `-U0`. Never `git add` the whole file.

If משרד\תפוס.txt names another session, wait. Never overwrite it.

**Why:** on 10.11.2026 commit db503ea swept motion-polish's unfinished animation work into my mail-link commit, and it went live with my deploy (version d48df11d). I had checked the diff earlier, but skipped it again after the "changed on disk" note.

When committing via `git hash-object` + `update-index` from a patched copy of HEAD, take `git show HEAD:kikar.html` in the SAME command as the commit, and check `git diff --cached --stat` shows only my line counts before committing. On 12.11.2026 HEAD moved between my copy and my commit (9baefd7), and the commit silently deleted another worker's update-99 (155 lines) and went live; fixed in d188313.

The same race hits the private-index method (GIT_INDEX_FILE + read-tree HEAD): on 22.11.2026 commit cbfdadc reverted another department's c55815c in site/functions/ai/index.ts, because HEAD moved between read-tree and commit (fixed in 3c6249d). After EVERY commit, run `git show --stat <id>` and check it lists only my files; if not, restore the foreign file from the commit it came from (`git rev-parse <theirs>:path` + update-index) in a new commit, and tell the manager.

Taking the lock: write my line and re-read it in one step. Never apply edits to kikar.html until that re-read confirms the lock is mine.

**How to apply:** check the diff right before each commit, and check what the clean worktree deploy carries before deploying.

Private-index race (24.11.2026, 4ccc911): another session committed between my `git read-tree HEAD` and my commit, so my commit silently reverted their 3 files; fixed in 6a3b2da. Right before `git commit`, check `git diff --cached --stat HEAD` lists only my files (plus kikar.html); if anything else shows, run read-tree again. Files with others' open changes: commit a blob of HEAD+my edit (git hash-object + update-index --cacheinfo).
