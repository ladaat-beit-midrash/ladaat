---
name: kikar-split-site-src
description: "since 12.11.2026 kikar.html is generated from 54 parts in site/src; edit parts, assemble, lock per part, commit via --stage"
metadata:
  node_type: memory
  type: project
  originSessionId: 38243133-4894-422b-86f8-94520b2ff7f2
  modified: 2026-11-12T13:46:54.813Z
---

Since 2026-11-12 (commit 03520c9) `kikar.html` is a generated file: the SPA is split into `site/src/{shell,css,js}` (order in `site/src/order.txt`), and `node site/src/assemble.mjs` stitches it byte for byte with a one-line banner on top. `build.ps1` assembles first; the checker's `assembled` test fails the gate if kikar.html ≠ src.

**Why:** seven workers waited on one lock (`משרד\תפוס.txt`) and once overwrote each other; Moshe approved the split to save credits too.
**How to apply:** edit only parts in `site/src`; lock per part `משרד\תפוס-<part>.txt` (`תפוס-db.txt` for db.js, `תפוס-order.txt` to add/split parts). Commit: `git add` own parts → `node site/src/assemble.mjs --stage` → `git commit` (never commit the on-disk kikar.html, it may hold others' unfinished parts). `--where N` maps a checker `kikar.html:N` to a part. Map: `משרד\עובדים\מפת-הקבצים.md`. Line-ending rule still applies: [[kikar-crlf-no-sed]].

**Pitfall (13.11.2026):** committing through a temporary index (`GIT_INDEX_FILE` + `git read-tree HEAD`) twice reverted other workers' commits that landed meanwhile (8043bb4, 054b3a6; both restored). Safe way when others have staged files: temp index → `git write-tree` → `git commit-tree -p <P>` → `git update-ref refs/heads/main <new> <P>` (fails instead of overwriting if HEAD moved), then `git diff --stat <P> HEAD` must list only your files.
